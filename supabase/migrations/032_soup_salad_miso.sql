-- Regular menu only: rename Salad to Soup/Salad and move Miso Soup into it.
-- Gluten-free Appetizer/Salad is unchanged.

UPDATE categories
SET name = 'Appetizer',
    description = 'Starters to enjoy before or with your meal.'
WHERE id = CAST('c1000001-0000-0000-0000-000000000003' AS uuid);

UPDATE categories
SET name = 'Soup/Salad',
    description = 'Soup and salads to enjoy before or with your meal.'
WHERE id = CAST('c1000001-0000-0000-0000-00000000000d' AS uuid);

UPDATE menu_items
SET category_id = CAST('c1000001-0000-0000-0000-00000000000d' AS uuid),
    sort_order = 1
WHERE id = CAST('a1000001-0000-0000-0000-00000000000b' AS uuid);

UPDATE menu_items SET sort_order = 2 WHERE id = CAST('a1000001-0000-0000-0000-000000000031' AS uuid);
UPDATE menu_items SET sort_order = 3 WHERE id = CAST('a1000001-0000-0000-0000-00000000000c' AS uuid);
UPDATE menu_items SET sort_order = 4 WHERE id = CAST('a1000001-0000-0000-0000-000000000032' AS uuid);
UPDATE menu_items SET sort_order = 5 WHERE id = CAST('a1000001-0000-0000-0000-000000000033' AS uuid);
UPDATE menu_items SET sort_order = 6 WHERE id = CAST('a1000001-0000-0000-0000-000000000030' AS uuid);
