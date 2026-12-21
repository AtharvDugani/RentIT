# RentIT Architecture Overview

## Folder Structure

- `Frontend/`: Static HTML5, CSS3, and vanilla JavaScript storefront (`index.html`, `products.html`, `device.html`, `login.html`, `register.html`, `list-device.html`, `account.html`, `help.html`, `script.js`, `style.css`).
- `Frontend/tests/`: Node test suite (`frontend.test.mjs`) covering XSS escaping, URL sanitization, INR currency formatting, product normalization, role checks, and HTML asset integrity.
- `Backend/`: Django + DRF API (`accounts`, `devices`, `orders`, `payments`, `delivery`, `reviews`, `disputes`) backed by MySQL.

## Frontend-Backend Contract

Set `window.RENTIT_CONFIG.apiBase` in `Frontend/script.js` to point at the Django origin. All authenticated calls use `credentials: 'include'` and expect JSON responses.
