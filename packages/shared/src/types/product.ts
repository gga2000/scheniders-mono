/** Fields shared by both platform and storefront Product types. */
export interface BaseProduct {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  compare_at_price?: number | null;
  image_url?: string | null;
  stock_quantity: number;
  reserved_quantity: number;
  sku?: string | null;
  is_archived: boolean;
  /** Sold by kg | m | l (idea 18): quantities are whole steps of unit_step, price is one step's. */
  sell_unit?: string | null;
  unit_step?: number | null;
}

/** Fields shared by both platform and storefront ProductVariant types. */
export interface BaseProductVariant {
  id: string;
  product_id: string;
  name: string;
  price?: number | null;
  stock_quantity: number;
  sku?: string | null;
}
