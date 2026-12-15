# Hotel Bhopal Inn - Management System

A comprehensive, luxury-focused Hotel Management System built with the MERN stack (MongoDB, Express, React, Node.js). This system manages room bookings, banquet events, inventory, and finances with a premium, high-end user interface.

## 🚀 Features

- **Luxury User Interface**: High-end design with smooth animations and premium aesthetics.
- **Dynamic Booking Engine**: Real-time room availability and booking management.
- **Banquet Management**: Dedicated module for event planning and banquet enquiries.
- **Inventory & Finance**: Comprehensive tracking of hotel assets and daily financial transactions.
- **Admin Dashboard**: Powerful analytics and management tools for hotel administrators.
- **Real-time Updates**: Socket.io integration for instant status updates across the system.

---

## 🛠️ Tech Stack

- **Frontend**: React.js, Vite, TailwindCSS, Framer Motion, Lucide Icons.
- **Backend**: Node.js, Express.js.
- **Database**: MongoDB (Atlas).
- **Authentication**: JWT (JSON Web Tokens).
- **Communication**: Socket.io, Axios.

---

## 📦 Installation & Setup

Follow these steps to get the project running locally on your machine.

### 1. Clone the Repository
```bash
git clone https://github.com/Obsidian-Six/Hotel-bhopal-inn.git
cd Hotel-bhopal-inn
```

### 2. Backend Setup
Go to the backend directory and install dependencies:
```bash
cd backend
npm install
```

Create a `.env` file in the `backend` folder and add the following:
```env
MONGO_URI=your_mongodb_atlas_connection_string
PORT=8000
JWT_SECRET=your_secure_random_string
FRONTEND_URL=http://localhost:5173
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_app_password
# Optional: Smart Pricing reads OTA prices through SerpApi (Google Hotels). The key can also be pasted in the admin.
SERPAPI_KEY=your_serpapi_key
```

### 3. Frontend Setup
Go to the frontend directory and install dependencies:
```bash
cd ../frontend
npm install
```

Create a `.env` file in the `frontend` folder and add:
```env
VITE_API_URL=http://localhost:8000
```

### 4. Seed Admin User
Run the following command in the `backend` folder to create an initial admin account:
```bash
cd backend
node seedAdmin.js
```
**Admin login:** set `ADMIN_PASSWORD` (staff admin) and `SUPERADMIN_PASSWORD` (super admin) in `backend/.env` before running the seed scripts. Passwords are never stored in the code. Change them any time from the admin panel with the Change Password button.

---

## 🚀 Running the Project

### Start Backend
```bash
cd backend
npm run start # or nodemon server.js
```

### Start Frontend
```bash
cd frontend
npm run dev
```

The frontend will be available at `http://localhost:5173`.
The backend will be available at `http://localhost:8000`.

---

## 💳 Paytm Cross-Check (Super Admin)

Super Admin → **Paytm Cross-Check** compares what the hotel's Paytm account actually received with the UPI / Card payments staff recorded on bookings and in Finance, and lists red flags to check by hand:

- **Recorded as UPI/Card but Paytm has no payment** (fake screenshot, wrong mode, money not received)
- **Paytm received money, nothing recorded in the CRM**
- **Amount differs** (recorded amount is not what Paytm received)
- **Refunds / chargebacks** sent from Paytm
- **Matched on amount only** (same amount, same day, far apart in time): confirm

Matching uses amount and time, not names: Paytm does not return the payer's name and a UPI payer is often not the guest.

Paytm data comes in three ways:
1. **Upload** the Payments report (CSV or Excel) from the Paytm dashboard. Works with no setup.
2. **Automatic pull** every 30 minutes (Paytm Order List API). Easiest: paste the Production MID and Merchant Key into the **Connect Paytm** box on the screen (checked with Paytm, key stored encrypted with a key derived from the server's JWT_SECRET, or PAYTM_SECRET if set). Or add them to `backend/.env` and restart:
   ```env
   PAYTM_MID=your_live_merchant_id
   PAYTM_MERCHANT_KEY=your_live_merchant_key
   # optional
   PAYTM_ENV=PRODUCTION        # or STAGING
   PAYTM_MODES=UPI,Card        # CRM payment modes that should appear in Paytm
   PAYTM_SYNC=off              # stop the automatic pull
   ```
3. **Daily report email** (no keys needed): in the Paytm dashboard, schedule the Payments / Settlement report to be emailed to the hotel inbox that is linked under Booking Email. The mail sync imports CSV/Excel attachments from verified Paytm senders (Paytm domain + DMARC pass) every few minutes.
4. **Webhook**: ask Paytm to send payment notifications to `https://api.hotelbhopalinn.com/api/paytm/webhook` (checked with the merchant key).

---

## 📄 License
This project is for internal hotel management use. All rights reserved.

---

## 👤 Author
Developed for **Hotel Bhopal Inn**.
