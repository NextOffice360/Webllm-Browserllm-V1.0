-- MariaDB / MySQL schema for Browser AI Studio ERP Catalog
-- Import this file via phpMyAdmin or the MySQL CLI in your hosting panel.

CREATE TABLE IF NOT EXISTS products (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  sku VARCHAR(64) NOT NULL,
  name VARCHAR(255) NOT NULL,
  category VARCHAR(120) NOT NULL DEFAULT 'General',
  price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  stock INT NOT NULL DEFAULT 0,
  description TEXT NOT NULL,
  embedding LONGTEXT NULL COMMENT 'Optional JSON float array cached from browser 23MB INT8 model',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_products_sku (sku),
  KEY idx_products_category (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO products (sku, name, category, price, stock, description)
VALUES
  ('APP-WNT-01', 'Alpine Insulated Winter Parka', 'Apparel', 129.99, 42, 'Waterproof thermal down coat built for freezing outdoor shifts and snow.'),
  ('APP-GLV-02', 'Thermal Fleece Work Gloves', 'Apparel', 24.50, 118, 'Cold-weather insulated grip gloves for refrigerated warehouse teams.'),
  ('WRH-SCN-03', 'Rugged 2D Wireless Barcode Scanner', 'Warehouse Hardware', 185.00, 19, 'Bluetooth handheld inventory scanner for fast pallet and shelf stocktakes.'),
  ('WRH-LBL-04', 'Direct Thermal Shipping Label Printer', 'Warehouse Hardware', 149.00, 11, 'Inkless 4x6 dispatch label printer compatible with USB and mobile POS.'),
  ('OFC-CHR-05', 'Ergonomic Mesh Task Chair', 'Office Furniture', 245.00, 14, 'Adjustable lumbar support desk seating for long accounting and ERP sessions.'),
  ('PWR-UPS-08', 'Compact 650VA Backup UPS Battery', 'Power & Networking', 79.00, 26, 'Surge-protected battery backup keeping routers and billing terminals online.')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  category = VALUES(category),
  price = VALUES(price),
  stock = VALUES(stock),
  description = VALUES(description);
