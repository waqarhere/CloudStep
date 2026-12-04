# Sole Studio

A responsive, no-build storefront that can be deployed as a static site on Netlify.

## Run locally

Open `index.html` in a browser, or serve this folder with any static file server.

## Deploy to Netlify

Create a new Netlify site and deploy this folder (or connect its Git repository). No build command or publish directory is required; the site files are at the project root.

## Product back office

Select the gear icon in the header and sign in to open the back office. It includes a store overview, order list and status updates, product management, and cart activity. Login stays active for the current browser tab.

The shopping bag supports quantity changes and subtotal calculation. Customers can place an order with their name, phone number, and delivery address. Orders are stored locally for the back office to review; no payment is collected.

**Static demo limitation:** the login credentials are included in browser JavaScript, and products, carts, and orders are stored in that browser's `localStorage`. This is not secure authentication and does not sync across shoppers, devices, or browsers. Before taking real orders, move credentials to a server-side authentication system and connect shared database storage.
