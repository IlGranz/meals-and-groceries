# Pasti e spesa

A phone app (PWA) for meal planning: pick the week's meals, the shopping list builds itself, and it goes out on WhatsApp with one tap.

The data lives in a personal Google Sheet, read and written through the script in `apps-script/Codice.gs` and protected by a secret code that stays on the phone.

The app's interface is in Italian.

## Setup

1. Create a Google Sheet with the tabs `Ricette`, `Salse`, `Extra` and `Stato` (the script creates any that are missing).
2. Follow the steps at the top of `apps-script/Codice.gs` to deploy it as a web app.
3. Run `impostaCodice` and open the link it logs on the phone, then install the app from Chrome (⋮ > Install app).
