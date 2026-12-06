import os
import uuid
from pathlib import Path

import pytest
import requests


BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL")
if not BASE_URL:
    from dotenv import dotenv_values
    frontend_env = Path(__file__).resolve().parents[2] / "frontend" / ".env"
    BASE_URL = dotenv_values(frontend_env).get("EXPO_PUBLIC_BACKEND_URL")
BASE_URL = BASE_URL.rstrip("/")


@pytest.fixture
def api():
    return requests.Session()


def admin_api(api):
    password = os.environ.get("ADMIN_PASSWORD")
    if not password:
        from dotenv import dotenv_values
        password = dotenv_values(Path(__file__).resolve().parents[1] / ".env").get("ADMIN_PASSWORD")
    assert password, "Set ADMIN_PASSWORD in the backend environment before running admin tests"
    login = api.post(f"{BASE_URL}/api/admin/login", json={"password": password})
    assert login.status_code == 200
    api.headers["Authorization"] = f"Bearer {login.json()['access_token']}"
    return api


def test_menu_seeded_and_structured(api):
    res = api.get(f"{BASE_URL}/api/menu")
    assert res.status_code == 200
    data = res.json()
    assert len(data) >= 12
    assert all({"id", "name", "category", "price", "available"}.issubset(x) for x in data)


def test_order_recomputes_price_and_finish_is_idempotent(api):
    menu = api.get(f"{BASE_URL}/api/menu").json()
    fries = next(x for x in menu if x["name"] == "Crispy Golden Fries")
    payload = {"customer_name": "TEST_API_" + uuid.uuid4().hex[:8], "items": [{
        "menu_item_id": fries["id"], "quantity": 2,
        "options": [{"group": "Portion Size", "label": "Large", "price_delta": 0},
                    {"group": "Dips", "label": "Cheese Sauce", "price_delta": 0}],
    }]}
    created = api.post(f"{BASE_URL}/api/orders", json=payload)
    assert created.status_code == 201
    order = created.json()
    assert order["total"] == 418
    finished = admin_api(api).post(f"{BASE_URL}/api/orders/{order['id']}/finish")
    assert finished.status_code == 200 and finished.json()["status"] == "finished"
    assert admin_api(api).post(f"{BASE_URL}/api/orders/{order['id']}/finish").status_code == 404


def test_order_name_is_optional(api):
    menu = api.get(f"{BASE_URL}/api/menu").json()
    item = next(x for x in menu if x["available"])
    created = api.post(
        f"{BASE_URL}/api/orders",
        json={"items": [{"menu_item_id": item["id"], "quantity": 1}]},
    )
    assert created.status_code == 201
    order = created.json()
    assert order["customer_name"] == "Guest"
    assert admin_api(api).post(f"{BASE_URL}/api/orders/{order['id']}/finish").status_code == 200


def test_admin_routes_require_a_valid_login(api):
    item = {
        "name": "AUTH_TEST",
        "description": "",
        "category": "Test",
        "price": 1,
        "image_url": "",
        "customizations": [],
        "available": True,
    }
    assert api.get(f"{BASE_URL}/api/orders").status_code == 401
    assert api.get(f"{BASE_URL}/api/orders?status=pending").status_code == 401
    assert api.post(f"{BASE_URL}/api/menu", json=item).status_code == 401
    assert api.put(f"{BASE_URL}/api/menu/000000000000000000000000", json=item).status_code == 401
    assert api.delete(f"{BASE_URL}/api/menu/000000000000000000000000").status_code == 401
    assert api.post(f"{BASE_URL}/api/orders/000000000000000000000000/finish").status_code == 401
    assert api.post(
        f"{BASE_URL}/api/upload",
        files={"file": ("photo.jpg", b"not-an-image", "image/jpeg")},
    ).status_code == 401

    invalid = requests.Session()
    invalid.headers["Authorization"] = "Bearer invalid"
    assert invalid.get(f"{BASE_URL}/api/orders?status=pending").status_code == 401

    password = os.environ.get("ADMIN_PASSWORD")
    if not password:
        from dotenv import dotenv_values
        password = dotenv_values(Path(__file__).resolve().parents[1] / ".env").get("ADMIN_PASSWORD")
    assert password
    assert api.post(f"{BASE_URL}/api/admin/login", json={"password": "incorrect"}).status_code == 401
    authorized = admin_api(api)
    assert authorized.get(f"{BASE_URL}/api/orders?status=pending").status_code == 200


def test_local_image_upload_works_without_object_storage(api):
    from dotenv import dotenv_values

    backend_env = dotenv_values(Path(__file__).resolve().parents[1] / ".env")
    if os.environ.get("EMERGENT_LLM_KEY") or backend_env.get("EMERGENT_LLM_KEY"):
        pytest.skip("Local fallback is only used without object-storage credentials")

    admin_api(api)
    image_bytes = b"test image data"
    uploaded = api.post(
        f"{BASE_URL}/api/upload",
        files={"file": ("test.png", image_bytes, "image/png")},
    )
    assert uploaded.status_code == 200
    image = api.get(f"{BASE_URL}{uploaded.json()['url']}")
    assert image.status_code == 200
    assert image.content == image_bytes


def test_cloudinary_upload_uses_backend_credentials(monkeypatch):
    import server

    monkeypatch.setattr(server, "CLOUDINARY_CLOUD_NAME", "test-cloud")
    monkeypatch.setattr(server, "CLOUDINARY_API_KEY", "test-key")
    monkeypatch.setattr(server, "CLOUDINARY_API_SECRET", "test-secret")
    captured = {}

    class UploadResponse:
        def raise_for_status(self):
            pass

        def json(self):
            return {
                "public_id": "vlg-cafe/menu/test-id",
                "secure_url": "https://res.cloudinary.com/test-cloud/image/upload/test-id.jpg",
            }

    def fake_post(url, **kwargs):
        captured["url"] = url
        captured.update(kwargs)
        return UploadResponse()

    monkeypatch.setattr(server.requests, "post", fake_post)
    public_id, secure_url = server._cloudinary_put(b"image data", "image/jpeg", "photo.jpg")

    assert captured["url"] == "https://api.cloudinary.com/v1_1/test-cloud/image/upload"
    assert captured["auth"] == ("test-key", "test-secret")
    assert captured["files"]["file"] == ("photo.jpg", b"image data", "image/jpeg")
    assert public_id == "vlg-cafe/menu/test-id"
    assert secure_url.startswith("https://res.cloudinary.com/")


def test_invalid_item_is_rejected(api):
    res = api.post(f"{BASE_URL}/api/orders", json={"customer_name": "TEST_BAD", "items": [{"menu_item_id": "bad", "quantity": 1}]})
    assert res.status_code == 400
    assert "not found" in res.json()["detail"].lower()


def test_orders_filters_and_missing_file(api):
    assert api.get(f"{BASE_URL}/api/orders?ids=").json() == []
    assert api.get(f"{BASE_URL}/api/files/does-not-exist.jpg").status_code == 404