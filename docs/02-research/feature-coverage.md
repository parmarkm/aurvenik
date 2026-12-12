# Counter sale coverage

| Workflow | Benchmark evidence | Aurvenik target |
| --- | --- | --- |
| Correct a quantity and confirm a payment | [Odoo POS 18, Sell products](https://github.com/odoo/documentation/blob/18.0/content/applications/sales/point_of_sale.rst) describes adding products, editing quantities and validating a payment. | [POS-002 and POS-003](../10-modules/18-pos/v0.1-counter-sale.md) use inline quantity controls and cash confirmation. |
| Sell at a counter without assigning a table | [Odoo restaurant features](https://github.com/odoo/documentation/blob/18.0/content/applications/sales/point_of_sale/restaurant.rst) describes a direct order without a table. | Start an order directly. Leave table management for a later iteration. |
| Compare speed and mistakes against Petpooja | Unverified. Petpooja's product pages were inaccessible during the initial review. | Measure both workflows on comparable hardware before claiming a UX improvement. |
