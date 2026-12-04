# Sole Studio

A responsive, no-build storefront that can be deployed as a static site on Netlify.

## Run locally

Open `index.html` in a browser, or serve this folder with any static file server.

## Deploy to Netlify

Create a new Netlify site and deploy this folder (or connect its Git repository). No build command or publish directory is required; the site files are at the project root.

## Product back office

Select the gear icon in the header to add, edit, or remove products. The catalog and shopping bag are saved in the current browser's `localStorage`. This is suitable for a local preview, but it does not sync products across shoppers or devices and is not an authenticated admin system. For a live store with shared inventory, connect a database and secure admin authentication before launch.

The bag supports quantity changes and subtotal calculation. No payment processing or order submission is configured.
