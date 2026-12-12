# Weather App

A full-stack weather web app with live weather, air quality (AQI), smart daily advice, activity suggestions, city comparison, and user accounts with saved favourite cities.

> **Live demo:** _add your link here after deployment_

## Features

- **City search** with current weather (temperature, feels like, humidity, wind, UV index)
- **Air Quality Index (AQI)** with a 7-day history chart
- **Smart advice** based on weather, UV and AQI (for example: carry an umbrella, wear a mask, use sunscreen)
- **Activity suggestions**: whether today is suitable for cricket, running or drying clothes
- **Compare two cities** side by side
- **°C / °F** unit toggle
- **User accounts**: sign up and log in
- **Favourite cities** saved per user
- Responsive layout with dark mode support

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | HTML, CSS, JavaScript, Chart.js |
| Backend | Node.js, Express |
| Database | MongoDB (Mongoose) |
| Auth | Token-based authentication |
| Data | [Open-Meteo](https://open-meteo.com/) weather, geocoding and air quality APIs |

## Project Structure

```
weather-app/
├── backend/
│   ├── middleware/
│   │   └── auth.js
│   ├── models/
│   │   ├── Favorite.js
│   │   └── User.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── favorites.js
│   │   └── weather.js
│   ├── package.json
│   └── server.js
└── frontend/
    ├── index.html
    ├── style.css
    └── script.js
```

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) 18 or newer
- A MongoDB database (local or [MongoDB Atlas](https://www.mongodb.com/atlas))

### 1. Clone the repository

```bash
git clone https://github.com/Vikramm01/weather-app.git
cd weather-app
```

### 2. Set up the backend

```bash
cd backend
npm install
```

Create a file named `.env` inside the `backend` folder:

```
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=any_long_random_string
PORT=4000
```

Start the server:

```bash
npm run dev
```

The API runs at `http://localhost:4000`. You can check it at `http://localhost:4000/api/health`.

### 3. Open the frontend

Open `frontend/index.html` in your browser (or use the VS Code **Live Server** extension).

The frontend talks to the backend through the `API` constant at the top of `frontend/script.js`. For a deployed version, change it to your hosted backend URL.

## API Overview

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/health` | Server and database status |
| GET | `/api/weather?lat=&lon=&unit=` | Weather for a location |
| POST | `/api/auth/...` | Sign up and log in |
| GET / POST / DELETE | `/api/favorites` | Manage a user's favourite cities (requires login) |

## Deployment

- **Database:** MongoDB Atlas
- **Backend:** Render (set `MONGO_URI` and `JWT_SECRET` as environment variables)
- **Frontend:** Netlify or Vercel (update `API` in `script.js` to the Render URL)

## Roadmap

- [ ] Email alerts when AQI or temperature crosses a user-defined limit
- [ ] Hourly and 7-day forecast view



## Acknowledgements

Weather, geocoding and air quality data by [Open-Meteo](https://open-meteo.com/).
