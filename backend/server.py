import asyncio
import hmac
import logging
import os
import uuid
from contextlib import suppress
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated, List, Optional
from urllib.parse import quote

import jwt
import requests
from bson import ObjectId
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, File, HTTPException, Query, UploadFile
from fastapi.responses import RedirectResponse, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, IndexModel, ReturnDocument
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field
from starlette.concurrency import run_in_threadpool
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env', override=True)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# ---------------------------------------------------------------------------
# Emergent managed object storage (menu item photos)
# ---------------------------------------------------------------------------
STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"
EMERGENT_KEY = os.environ.get("EMERGENT_LLM_KEY")
CLOUDINARY_CLOUD_NAME = os.environ.get("CLOUDINARY_CLOUD_NAME", "").strip()
CLOUDINARY_API_KEY = os.environ.get("CLOUDINARY_API_KEY", "").strip()
CLOUDINARY_API_SECRET = os.environ.get("CLOUDINARY_API_SECRET", "").strip()
APP_NAME = "vlg-cafe"
storage_key: Optional[str] = None


def _cloudinary_put(data: bytes, content_type: str, original_name: str) -> tuple[str, str]:
    url = f"https://api.cloudinary.com/v1_1/{quote(CLOUDINARY_CLOUD_NAME, safe='')}/image/upload"
    resp = requests.post(
        url,
        auth=(CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET),
        data={
            "folder": f"{APP_NAME}/menu",
            "public_id": uuid.uuid4().hex,
            "overwrite": "false",
        },
        files={"file": (original_name, data, content_type)},
        timeout=120,
    )
    resp.raise_for_status()
    result = resp.json()
    public_id = result.get("public_id")
    secure_url = result.get("secure_url")
    if not isinstance(public_id, str) or not isinstance(secure_url, str):
        raise ValueError("Cloudinary response did not include an asset URL")
    return public_id, secure_url


def init_storage() -> str:
    """Init once at startup; idempotent, returns a reusable storage_key."""
    global storage_key
    if storage_key:
        return storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_KEY}, timeout=30)
    resp.raise_for_status()
    storage_key = resp.json()["storage_key"]
    return storage_key


def _storage_put(path: str, data: bytes, content_type: str) -> dict:
    global storage_key
    key = init_storage()
    resp = requests.put(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key, "Content-Type": content_type},
        data=data,
        timeout=120,
    )
    if resp.status_code == 503:  # stale key -> reset and retry once
        storage_key = None
        key = init_storage()
        resp = requests.put(
            f"{STORAGE_URL}/objects/{path}",
            headers={"X-Storage-Key": key, "Content-Type": content_type},
            data=data,
            timeout=120,
        )
    resp.raise_for_status()
    return resp.json()


def _storage_get(path: str) -> tuple[bytes, str]:
    global storage_key
    key = init_storage()
    resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key}, timeout=60)
    if resp.status_code == 503:
        storage_key = None
        key = init_storage()
        resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key}, timeout=60)
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")


# ---------------------------------------------------------------------------
# Models (PyObjectId / BaseDocument pattern)
# ---------------------------------------------------------------------------
def _oid_to_str(v):
    return str(v) if isinstance(v, ObjectId) else v


PyObjectId = Annotated[str, BeforeValidator(_oid_to_str)]


class BaseDocument(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: Optional[PyObjectId] = None

    def to_mongo(self) -> dict:
        d = self.model_dump(exclude_none=True, exclude={"id"})
        if self.id:
            d["_id"] = ObjectId(self.id)
        return d

    @classmethod
    def from_mongo(cls, doc: dict):
        d = dict(doc)
        if "_id" in d:
            d["id"] = str(d.pop("_id"))
        return cls(**d)


def new_id() -> str:
    return str(ObjectId())


def parse_oid(raw: str) -> ObjectId:
    try:
        return ObjectId(raw)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid id")


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


class CustomizationOption(BaseModel):
    label: str
    price_delta: float = 0.0


class CustomizationGroup(BaseModel):
    name: str
    type: str = "single"  # "single" (radio) | "multi" (checkbox)
    options: List[CustomizationOption] = []


class MenuItem(BaseDocument):
    name: str
    description: str = ""
    category: str
    price: float
    image_url: str = ""
    customizations: List[CustomizationGroup] = []
    available: bool = True
    created_at: datetime = Field(default_factory=now_utc)
    deleted_at: Optional[datetime] = None


class MenuItemIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=400)
    category: str = Field(min_length=1, max_length=40)
    price: float = Field(ge=0)
    image_url: str = ""
    customizations: List[CustomizationGroup] = []
    available: bool = True


class OptionPick(BaseModel):
    group: str
    label: str
    price_delta: float = 0.0


class OrderItemIn(BaseModel):
    menu_item_id: str
    quantity: int = Field(ge=1, le=30)
    options: List[OptionPick] = []


class OrderIn(BaseModel):
    customer_name: str = Field(default="Guest", max_length=40)
    items: List[OrderItemIn] = Field(min_length=1)


class AdminLoginIn(BaseModel):
    password: str = Field(min_length=1, max_length=512)


class OrderItem(BaseModel):
    menu_item_id: str
    name: str
    base_price: float
    unit_price: float
    quantity: int
    options: List[OptionPick] = []
    line_total: float


class Order(BaseDocument):
    customer_name: str
    items: List[OrderItem]
    total: float
    status: str = "pending"  # pending | finished
    created_at: datetime = Field(default_factory=now_utc)
    finished_at: Optional[datetime] = None


class UploadRecord(BaseDocument):
    path: str
    original_name: str = ""
    content_type: str = "image/jpeg"
    storage_backend: str = "object"
    public_url: str = ""
    created_at: datetime = Field(default_factory=now_utc)


INDEXES: dict[str, list[IndexModel]] = {
    "menu_items": [
        IndexModel([("category", ASCENDING)], name="category_asc"),
        IndexModel([("created_at", ASCENDING)], name="created_at_asc"),
    ],
    "orders": [
        IndexModel([("status", ASCENDING), ("created_at", ASCENDING)], name="status_created"),
        IndexModel([("created_at", ASCENDING)], name="created_at_asc"),
    ],
    "uploads": [
        IndexModel([("path", ASCENDING)], name="path", unique=True),
    ],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


# ---------------------------------------------------------------------------
# Seed demo menu (only when the collection is empty)
# ---------------------------------------------------------------------------
SEED_ITEMS = [
    {
        "name": "Crispy Golden Fries",
        "description": "Hand-cut, twice-fried, salt-dusted golden fries",
        "category": "Sides", "price": 99,
        "image_url": "https://images.unsplash.com/photo-1598679253544-2c97992403ea?q=85&w=800&fm=jpg",
        "customizations": [
            {"name": "Portion Size", "type": "single", "options": [
                {"label": "Small", "price_delta": 0}, {"label": "Medium", "price_delta": 40}, {"label": "Large", "price_delta": 80}]},
            {"name": "Dips", "type": "multi", "options": [
                {"label": "Cheese Sauce", "price_delta": 30}, {"label": "Salsa", "price_delta": 20}, {"label": "Chipotle Mayo", "price_delta": 25}]},
        ],
    },
    {
        "name": "Classic Cheeseburger",
        "description": "Flame-grilled patty, cheddar, house sauce, pickles",
        "category": "Burgers", "price": 149,
        "image_url": "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?q=85&w=800&fm=jpg",
        "customizations": [
            {"name": "Add-ons", "type": "multi", "options": [
                {"label": "Extra Patty", "price_delta": 60}, {"label": "Extra Cheese", "price_delta": 30}, {"label": "Crispy Bacon", "price_delta": 50}]},
            {"name": "Spice Level", "type": "single", "options": [
                {"label": "Mild", "price_delta": 0}, {"label": "Medium", "price_delta": 0}, {"label": "Hot", "price_delta": 0}]},
        ],
    },
    {
        "name": "Double Decker Burger",
        "description": "Two patties, double cheese, caramelised onions",
        "category": "Burgers", "price": 219,
        "image_url": "https://images.unsplash.com/photo-1788601405398-e8a4d3a6d7c9?q=85&w=800&fm=jpg",
        "customizations": [
            {"name": "Add-ons", "type": "multi", "options": [
                {"label": "Extra Patty", "price_delta": 70}, {"label": "Fried Egg", "price_delta": 25}, {"label": "Jalapenos", "price_delta": 15}]},
        ],
    },
    {
        "name": "Margherita Pizza",
        "description": "Stone-baked, san marzano tomato, fresh basil, mozzarella",
        "category": "Mains", "price": 229,
        "image_url": "https://images.unsplash.com/photo-1513104890138-7c749659a591?q=85&w=800&fm=jpg",
        "customizations": [
            {"name": "Portion Size", "type": "single", "options": [
                {"label": "8 inch", "price_delta": 0}, {"label": "10 inch", "price_delta": 90}, {"label": "12 inch", "price_delta": 160}]},
            {"name": "Extra Toppings", "type": "multi", "options": [
                {"label": "Olives", "price_delta": 30}, {"label": "Jalapenos", "price_delta": 30}, {"label": "Mushroom", "price_delta": 40}]},
        ],
    },
    {
        "name": "Garden Fresh Salad",
        "description": "Crisp greens, cherry tomato, feta, citrus dressing",
        "category": "Starters", "price": 129,
        "image_url": "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=85&w=800&fm=jpg",
        "customizations": [
            {"name": "Dressing", "type": "single", "options": [
                {"label": "Ranch", "price_delta": 0}, {"label": "Balsamic", "price_delta": 0}, {"label": "Italian", "price_delta": 0}]},
        ],
    },
    {
        "name": "Cold Coffee",
        "description": "Slow-brewed, blended thick, topped with cream",
        "category": "Beverages", "price": 89,
        "image_url": "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?q=85&w=800&fm=jpg",
        "customizations": [
            {"name": "Size", "type": "single", "options": [
                {"label": "Regular", "price_delta": 0}, {"label": "Large", "price_delta": 40}]},
            {"name": "Add-ons", "type": "multi", "options": [
                {"label": "Whipped Cream", "price_delta": 25}, {"label": "Ice Cream Scoop", "price_delta": 45}]},
        ],
    },
    {
        "name": "Death by Chocolate Cake",
        "description": "Triple layer fudge, molten centre, cocoa crumble",
        "category": "Desserts", "price": 139,
        "image_url": "https://images.unsplash.com/photo-1578985545062-69928b1d9587?q=85&w=800&fm=jpg",
        "customizations": [
            {"name": "Portion Size", "type": "single", "options": [
                {"label": "Single Slice", "price_delta": 0}, {"label": "Extra Slice", "price_delta": 70}]},
        ],
    },
    {
        "name": "Retro Milkshake",
        "description": "Old-school thick shake, whipped top, cherry finish",
        "category": "Beverages", "price": 129,
        "image_url": "https://images.unsplash.com/photo-1678712803863-6cd22f6b9dba?q=85&w=800&fm=jpg",
        "customizations": [
            {"name": "Flavour", "type": "single", "options": [
                {"label": "Vanilla", "price_delta": 0}, {"label": "Chocolate", "price_delta": 20}, {"label": "Strawberry", "price_delta": 20}, {"label": "Oreo", "price_delta": 40}]},
            {"name": "Size", "type": "single", "options": [
                {"label": "Regular", "price_delta": 0}, {"label": "Large", "price_delta": 40}]},
        ],
    },
    {
        "name": "Farmhouse Veggie Burger",
        "description": "Grilled veg patty, smoky mayo, crunchy slaw",
        "category": "Burgers", "price": 159,
        "image_url": "https://images.unsplash.com/photo-1520072959219-cbc95e6d09ac?q=85&w=800&fm=jpg",
        "customizations": [
            {"name": "Add-ons", "type": "multi", "options": [
                {"label": "Extra Cheese", "price_delta": 30}, {"label": "Avocado", "price_delta": 40}]},
        ],
    },
    {
        "name": "Cheesy Garlic Bread",
        "description": "Toasted baguette, mozzarella, garlic butter, herbs",
        "category": "Sides", "price": 109,
        "image_url": "https://images.unsplash.com/photo-1573140247632-f8fd7cd97120?q=85&w=800&fm=jpg",
        "customizations": [
            {"name": "Portion Size", "type": "single", "options": [
                {"label": "4 pc", "price_delta": 0}, {"label": "8 pc", "price_delta": 60}]},
        ],
    },
    {
        "name": "Iced Lemon Tea",
        "description": "Brewed black tea, lemon, mint, over ice",
        "category": "Beverages", "price": 69,
        "image_url": "https://images.unsplash.com/photo-1556679343-c7306c1976bc?q=85&w=800&fm=jpg",
        "customizations": [
            {"name": "Size", "type": "single", "options": [
                {"label": "Regular", "price_delta": 0}, {"label": "Large", "price_delta": 30}]},
        ],
    },
    {
        "name": "Choco Lava Cake",
        "description": "Warm molten chocolate dusted with cocoa",
        "category": "Desserts", "price": 119,
        "image_url": "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?q=85&w=800&fm=jpg",
        "customizations": [],
    },
]


async def seed_menu() -> None:
    if await db.menu_items.count_documents({}) > 0:
        return
    docs = [MenuItem(id=new_id(), **item).to_mongo() for item in SEED_ITEMS]
    if docs:
        await db.menu_items.insert_many(docs)
        logger.info("Seeded %d demo menu items", len(docs))


# ---------------------------------------------------------------------------
# App + routes
# ---------------------------------------------------------------------------
app = FastAPI()
api_router = APIRouter(prefix="/api")
admin_bearer = HTTPBearer(auto_error=False)
ADMIN_TOKEN_AUDIENCE = "vlg-cafe-admin"


def admin_auth_config() -> tuple[str, str]:
    password = os.environ.get("ADMIN_PASSWORD", "")
    token_secret = os.environ.get("ADMIN_TOKEN_SECRET", "")
    if not password or len(token_secret) < 32:
        raise HTTPException(
            status_code=503,
            detail=(
                "Admin access is not configured. Set a non-empty ADMIN_PASSWORD "
                "and ADMIN_TOKEN_SECRET (at least 32 characters) in backend/.env."
            ),
        )
    return password, token_secret


def require_admin(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(admin_bearer),
) -> None:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=401,
            detail="Admin login required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    _, token_secret = admin_auth_config()
    try:
        claims = jwt.decode(
            credentials.credentials,
            token_secret,
            algorithms=["HS256"],
            audience=ADMIN_TOKEN_AUDIENCE,
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=401,
            detail="Admin session expired or invalid",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if claims.get("sub") != "admin":
        raise HTTPException(status_code=401, detail="Admin session expired or invalid")


@api_router.post("/admin/login")
async def admin_login(input: AdminLoginIn):
    password, token_secret = admin_auth_config()
    if not hmac.compare_digest(input.password, password):
        raise HTTPException(status_code=401, detail="Incorrect admin password")
    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {
            "sub": "admin",
            "aud": ADMIN_TOKEN_AUDIENCE,
            "iat": now,
            "exp": now + timedelta(hours=8),
        },
        token_secret,
        algorithm="HS256",
    )
    return {"access_token": token, "token_type": "bearer", "expires_in": 28800}


@api_router.get("/menu", response_model=List[MenuItem])
async def list_menu():
    docs = (
        await db.menu_items.find({"deleted_at": None})
        .sort([("category", ASCENDING), ("created_at", ASCENDING)])
        .to_list(1000)
    )
    return [MenuItem.from_mongo(d) for d in docs]


@api_router.post(
    "/menu",
    response_model=MenuItem,
    status_code=201,
    dependencies=[Depends(require_admin)],
)
async def create_menu_item(input: MenuItemIn):
    item = MenuItem(id=new_id(), **input.model_dump())
    await db.menu_items.insert_one(item.to_mongo())
    return item


@api_router.put(
    "/menu/{item_id}",
    response_model=MenuItem,
    dependencies=[Depends(require_admin)],
)
async def update_menu_item(item_id: str, input: MenuItemIn):
    oid = parse_oid(item_id)
    doc = await db.menu_items.find_one_and_update(
        {"_id": oid, "deleted_at": None},
        {"$set": input.model_dump()},
        return_document=ReturnDocument.AFTER,
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Menu item not found")
    return MenuItem.from_mongo(doc)


@api_router.delete("/menu/{item_id}", dependencies=[Depends(require_admin)])
async def delete_menu_item(item_id: str):
    oid = parse_oid(item_id)
    res = await db.menu_items.update_one(
        {"_id": oid, "deleted_at": None},
        {"$set": {"deleted_at": now_utc()}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Menu item not found")
    return {"ok": True}


@api_router.post("/orders", response_model=Order, status_code=201)
async def create_order(input: OrderIn):
    order_items: List[OrderItem] = []
    for raw in input.items:
        try:
            item_doc = await db.menu_items.find_one({"_id": ObjectId(raw.menu_item_id), "deleted_at": None})
        except Exception:
            item_doc = None
        if not item_doc:
            raise HTTPException(status_code=400, detail="Menu item not found")
        item = MenuItem.from_mongo(item_doc)
        if not item.available:
            raise HTTPException(status_code=400, detail=f"'{item.name}' is sold out")
        picks: List[OptionPick] = []
        for opt in raw.options:
            delta = opt.price_delta
            for group in item.customizations:
                if group.name == opt.group:
                    for option in group.options:
                        if option.label == opt.label:
                            delta = option.price_delta
                            break
                    break
            picks.append(OptionPick(group=opt.group, label=opt.label, price_delta=delta))
        unit = round(item.price + sum(p.price_delta for p in picks), 2)
        order_items.append(OrderItem(
            menu_item_id=str(item.id),
            name=item.name,
            base_price=item.price,
            unit_price=unit,
            quantity=raw.quantity,
            options=picks,
            line_total=round(unit * raw.quantity, 2),
        ))
    order = Order(
        id=new_id(),
        customer_name=input.customer_name.strip() or "Guest",
        items=order_items,
        total=round(sum(i.line_total for i in order_items), 2),
    )
    await db.orders.insert_one(order.to_mongo())
    return order


@api_router.get("/orders", response_model=List[Order])
async def list_orders(
    status: Optional[str] = Query(None),
    ids: Optional[str] = Query(None),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(admin_bearer),
):
    if ids is None:
        require_admin(credentials)
    query: dict = {"deleted_at": None}
    if ids is not None:
        valid = []
        for raw in ids.split(","):
            try:
                valid.append(ObjectId(raw.strip()))
            except Exception:
                pass
        if not valid:
            return []
        query["_id"] = {"$in": valid}
    elif status:
        query["status"] = status
    docs = await db.orders.find(query).sort("created_at", ASCENDING).to_list(200)
    return [Order.from_mongo(d) for d in docs]


@api_router.post(
    "/orders/{order_id}/finish",
    response_model=Order,
    dependencies=[Depends(require_admin)],
)
async def finish_order(order_id: str):
    oid = parse_oid(order_id)
    doc = await db.orders.find_one_and_update(
        {"_id": oid, "status": "pending"},
        {"$set": {"status": "finished", "finished_at": now_utc()}},
        return_document=ReturnDocument.AFTER,
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Order not found or already finished")
    return Order.from_mongo(doc)


MAX_IMAGE_BYTES = 6 * 1024 * 1024
ALLOWED_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
LOCAL_UPLOAD_DIR = ROOT_DIR / "uploads" / "menu"


def _local_upload_file(path: str) -> Path:
    parts = path.split("/")
    if len(parts) != 4 or parts[:3] != [APP_NAME, "uploads", "menu"]:
        raise FileNotFoundError(path)
    filename = parts[3]
    stem, separator, extension = filename.rpartition(".")
    if (
        not separator
        or len(stem) != 32
        or any(char not in "0123456789abcdef" for char in stem)
        or extension not in ALLOWED_TYPES.values()
    ):
        raise FileNotFoundError(path)
    return LOCAL_UPLOAD_DIR / filename


def _local_storage_put(path: str, data: bytes) -> None:
    target = _local_upload_file(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)


def _local_storage_get(path: str) -> bytes:
    return _local_upload_file(path).read_bytes()


@api_router.post("/upload", dependencies=[Depends(require_admin)])
async def upload_image(file: UploadFile = File(...)):
    data = await file.read()
    if len(data) == 0:
        raise HTTPException(status_code=400, detail="Empty file")
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image too large (max 6MB)")
    ctype = (file.content_type or "image/jpeg").split(";")[0]
    ext = ALLOWED_TYPES.get(ctype)
    if not ext:
        raise HTTPException(status_code=415, detail="Only JPEG, PNG or WEBP images")
    cloudinary_config = (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET)
    if any(cloudinary_config) and not all(cloudinary_config):
        raise HTTPException(
            status_code=503,
            detail="Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET together",
        )
    public_url = ""
    if all(cloudinary_config):
        try:
            path, public_url = await run_in_threadpool(
                _cloudinary_put,
                data,
                ctype,
                file.filename or f"menu-photo.{ext}",
            )
        except (requests.RequestException, ValueError) as exc:
            logger.error("Cloudinary upload failed: %s", exc)
            raise HTTPException(status_code=502, detail="Cloudinary image upload failed, please try again")
        storage_backend = "cloudinary"
    elif EMERGENT_KEY:
        path = f"{APP_NAME}/uploads/menu/{uuid.uuid4().hex}.{ext}"
        try:
            await run_in_threadpool(_storage_put, path, data, ctype)
        except requests.RequestException as exc:
            logger.error("storage put failed: %s", exc)
            raise HTTPException(status_code=502, detail="Image upload failed, please try again")
        storage_backend = "object"
    else:
        path = f"{APP_NAME}/uploads/menu/{uuid.uuid4().hex}.{ext}"
        try:
            await run_in_threadpool(_local_storage_put, path, data)
        except OSError as exc:
            logger.error("local image storage failed: %s", exc)
            raise HTTPException(status_code=500, detail="Image could not be saved locally")
        storage_backend = "local"
    rec = UploadRecord(
        id=new_id(),
        path=path,
        original_name=file.filename or "upload",
        content_type=ctype,
        storage_backend=storage_backend,
        public_url=public_url,
    )
    await db.uploads.insert_one(rec.to_mongo())
    return {"url": public_url or f"/api/files/{path}", "path": path}


@api_router.get("/files/{path:path}")
async def get_file(path: str):
    rec = await db.uploads.find_one({"path": path})
    if not rec:
        raise HTTPException(status_code=404, detail="File not found")
    if rec.get("storage_backend") == "cloudinary":
        if not rec.get("public_url"):
            raise HTTPException(status_code=404, detail="File not found")
        return RedirectResponse(rec["public_url"])
    if rec.get("storage_backend") == "local":
        try:
            data = await run_in_threadpool(_local_storage_get, path)
        except FileNotFoundError:
            raise HTTPException(status_code=404, detail="File not found")
        except OSError as exc:
            logger.error("local image read failed: %s", exc)
            raise HTTPException(status_code=500, detail="File unavailable")
        return Response(
            content=data,
            media_type=rec.get("content_type", "application/octet-stream"),
            headers={"Cache-Control": "public, max-age=31536000, immutable"},
        )
    try:
        data, ctype = await run_in_threadpool(_storage_get, path)
    except requests.RequestException as exc:
        logger.error("storage get failed: %s", exc)
        raise HTTPException(status_code=502, detail="File unavailable")
    return Response(content=data, media_type=ctype, headers={"Cache-Control": "public, max-age=31536000, immutable"})


# Probe endpoint for the deployer and pod health checks: root-level (not /api), no DB call.
@app.get("/health", include_in_schema=False)
@app.head("/health", include_in_schema=False)
async def health():
    return {"status": "ok"}


app.include_router(api_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    app.state.index_task = asyncio.create_task(ensure_indexes())
    asyncio.create_task(seed_menu())
    if EMERGENT_KEY:
        def _init():
            try:
                init_storage()
                logger.info("Object storage initialised")
            except Exception as exc:
                logger.error("storage init failed: %s", exc)
        await run_in_threadpool(_init)


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
