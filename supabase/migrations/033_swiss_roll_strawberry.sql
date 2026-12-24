-- Reattach Strawberry as a Swiss Roll Cake flavour choice.

INSERT INTO menu_options (id, name, price_modifier, sort_order)
VALUES (
  CAST('33333333-3333-3333-3333-333333333803' AS uuid),
  'Strawberry',
  0,
  92
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    price_modifier = EXCLUDED.price_modifier,
    sort_order = EXCLUDED.sort_order;

INSERT INTO menu_item_options (menu_item_id, menu_option_id)
VALUES (
  CAST('a1000001-0000-0000-0000-00000000005d' AS uuid),
  CAST('33333333-3333-3333-3333-333333333803' AS uuid)
)
ON CONFLICT DO NOTHING;
