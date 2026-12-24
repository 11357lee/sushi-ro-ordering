-- GF California and GF Galaxy are not raw. Hokigai is not raw on regular or GF menus.

DELETE FROM menu_item_labels
WHERE menu_item_id IN (
  CAST('a2000001-0000-0000-0000-000000000036' AS uuid),
  CAST('a2000001-0000-0000-0000-00000000002a' AS uuid),
  CAST('a1000001-0000-0000-0000-00000000001d' AS uuid),
  CAST('a2000001-0000-0000-0000-00000000000f' AS uuid)
)
AND label_id IN (SELECT id FROM labels WHERE slug = 'raw');
