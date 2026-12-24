-- GF California traditional roll and GF Galaxy fusion roll. Safe to re-run.

-- Make room after Negi Hamachi in GF Traditional Roll.
UPDATE menu_items
SET sort_order = sort_order + 1
WHERE category_id = CAST('c2000001-0000-0000-0000-000000000001' AS uuid)
  AND sort_order >= 4
  AND id <> CAST('a2000001-0000-0000-0000-000000000036' AS uuid)
  AND NOT EXISTS (
    SELECT 1 FROM menu_items WHERE id = CAST('a2000001-0000-0000-0000-000000000036' AS uuid)
  );

INSERT INTO menu_items (
  id, category_id, name, description, price, is_available, has_roll_options, sort_order
) VALUES (
  CAST('a2000001-0000-0000-0000-000000000036' AS uuid),
  CAST('c2000001-0000-0000-0000-000000000001' AS uuid),
  'CALIFORNIA (GF)',
  '6 pcs - Cucumber, avocado, gluten free crab meat, fish roe',
  8.5,
  true,
  true,
  4
)
ON CONFLICT (id) DO UPDATE SET
  category_id = EXCLUDED.category_id,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  price = EXCLUDED.price,
  is_available = EXCLUDED.is_available,
  has_roll_options = EXCLUDED.has_roll_options,
  sort_order = EXCLUDED.sort_order;

INSERT INTO menu_item_options (menu_item_id, menu_option_id) VALUES
  (CAST('a2000001-0000-0000-0000-000000000036' AS uuid), CAST('33333333-3333-3333-3333-333333333301' AS uuid)),
  (CAST('a2000001-0000-0000-0000-000000000036' AS uuid), CAST('33333333-3333-3333-3333-333333333302' AS uuid))
ON CONFLICT DO NOTHING;

INSERT INTO menu_item_labels (menu_item_id, label_id)
SELECT CAST('a2000001-0000-0000-0000-000000000036' AS uuid), l.id
FROM labels l WHERE l.slug = 'raw'
ON CONFLICT DO NOTHING;

-- Galaxy sits before Rock'n Roll in GF Fusion Roll.
UPDATE menu_items
SET sort_order = 6
WHERE id = CAST('a2000001-0000-0000-0000-00000000002b' AS uuid)
  AND NOT EXISTS (
    SELECT 1 FROM menu_items WHERE id = CAST('a2000001-0000-0000-0000-00000000002a' AS uuid)
  );

INSERT INTO menu_items (
  id, category_id, name, description, price, is_available, has_roll_options, sort_order
) VALUES (
  CAST('a2000001-0000-0000-0000-00000000002a' AS uuid),
  CAST('c2000001-0000-0000-0000-000000000004' AS uuid),
  'GALAXY (GF)',
  '8 pcs - Cucumber, cream cheese. Topped with smoked salmon, gluten free crab meat, mayo, fried ginger, green onion',
  16,
  true,
  true,
  5
)
ON CONFLICT (id) DO UPDATE SET
  category_id = EXCLUDED.category_id,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  price = EXCLUDED.price,
  is_available = EXCLUDED.is_available,
  has_roll_options = EXCLUDED.has_roll_options,
  sort_order = EXCLUDED.sort_order;

INSERT INTO menu_item_options (menu_item_id, menu_option_id) VALUES
  (CAST('a2000001-0000-0000-0000-00000000002a' AS uuid), CAST('33333333-3333-3333-3333-333333333302' AS uuid))
ON CONFLICT DO NOTHING;

INSERT INTO menu_item_labels (menu_item_id, label_id)
SELECT CAST('a2000001-0000-0000-0000-00000000002a' AS uuid), l.id
FROM labels l WHERE l.slug IN ('cheese', 'raw')
ON CONFLICT DO NOTHING;
