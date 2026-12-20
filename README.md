# KAYA

KAYA is an ethnic wear storefront with a product catalogue, shopping bag, customer accounts and an admin dashboard. The [Kaya](Kaya/) folder contains the website and its local Python server.

## Run locally

With Python 3 installed, open `Kaya/Start Kaya.cmd` on Windows or run the following command from the repository root.

```sh
python Kaya/kaya-server.py
```

Use `python3` if that is the name of your Python installation. The server uses the Python standard library. No build step is required.

- [Open the storefront](http://localhost:3000/)
- [Manage products](http://localhost:3000/admin.html#products)
- [Edit storefront pages](http://localhost:3000/admin.html#pages)

Press Ctrl+C in the terminal to stop the server. To use another port, run `python Kaya/kaya-server.py --port 3001`.

## Product photos and sizes

Choose **Products → + Add Product**. Upload photos with names such as `maroon-M-front.jpg` and `navy-L-back.jpg`. Choose **Create variants from filenames** to fill in recognised colours and sizes. You can also select size presets or type custom sizes.

Check the photo assigned to each variant, adjust it if needed, enter the stock quantities and select **Save Product**. Local preview keeps the originals and makes smaller images for cards and thumbnails.

## Where changes are saved

The local preview runs on the loopback interface and lets you explore the dashboard without signing in. Products, product photos, test orders and account details stay in browser storage for the current address and port. A fresh browser starts with an empty local catalogue and shows example products.

The Pages editor writes to `Kaya/page-content.json` and saves uploaded page images alongside it. Commit these files to share page edits. The repository includes the browser-side Supabase configuration. The hosted database, storage contents and browser data are separate from this source code.

## Assets

See the [sign-in design preview](KAYA-sign-in-preview.jpg), [photo credits](Kaya/photo-credits.md) and [Montserrat licence](Kaya/montserrat-license.txt).
