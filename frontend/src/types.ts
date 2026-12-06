export type CustomizationOption = {
  label: string;
  price_delta: number;
};

export type CustomizationGroup = {
  name: string;
  type: "single" | "multi";
  options: CustomizationOption[];
};

export type MenuItem = {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  image_url: string;
  customizations: CustomizationGroup[];
  available: boolean;
  created_at: string;
};

export type OrderItemOption = {
  group: string;
  label: string;
  price_delta: number;
};

export type OrderItem = {
  menu_item_id: string;
  name: string;
  base_price: number;
  unit_price: number;
  quantity: number;
  options: OrderItemOption[];
  line_total: number;
};

export type Order = {
  id: string;
  customer_name: string;
  items: OrderItem[];
  total: number;
  status: "pending" | "finished";
  created_at: string;
  finished_at: string | null;
};
