# Quotation maker

Make GST quotations, then follow each one from Quoted to Delivered.

- **Quotations:** every quotation with search, stage filters and totals. Click one for its details, PDF, WhatsApp message and history.
- **Process:** a board with one column per stage. Drag a card or press its button to move it. Dispatch asks for transporter, vehicle and LR number; delivery asks who received it.
- **Scan QR** in a new quotation adds products by camera. The QR must hold the same text as the item's QR code in the price list. An unknown code asks for the name and rate once, then remembers it.
- **Products:** search a product to see every quotation with it, plus quantities being made, rates given, top customers and what it is quoted with.
- **Price list** and **Settings:** items, business details, logo, terms and the stages in between.

## Run it

    npm install
    npm run dev

Without the two Supabase values below, it runs in test mode and keeps data in the browser.

## Connect Supabase

1. Run `sql/setup.sql` once in the SQL Editor. All names start with `qm_`. Then run `sql/photos.sql` once for product photos.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (see `.env.example`), then build again.
3. To add a login: create the user in Authentication > Users, then run

       insert into qm_users(user_id, email, role)
       select id, email, 'staff' from auth.users where email = 'name@example.com';

`owner` can do everything. `staff` can make, edit and move quotations, but cannot delete them or change the price list and settings.

## Deploy on Render

Static site, build command `npm install; npm run build`, publish folder `dist`.
