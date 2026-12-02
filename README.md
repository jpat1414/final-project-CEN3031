# WeatherWindow

WeatherWindow is a full-stack weather and outdoor activity planner

The frontend connects to the deployed AWS API by default

## Technology Stack

### Frontend

- React 19
- Vite 7
- CSS

### Backend

- Node.js
- Express 5
- MySQL 2
- JSON Web Tokens
- serverless-http

### Infrastructure and External Data

- Amazon API Gateway
- AWS Lambda
- Amazon RDS MySQL
- National Weather Service API
- Open-Meteo geocoding API
- GeoNames city data

## Prerequisites

- Git
- Node.js 22 (verified setup in the repository integration documentation)
- npm
- A modern browser

No AWS account or locally running backend is needed for this.

## Installation and Run

The frontend uses the deployed AWS backend automatically.

```powershell
git clone https://github.com/jpat1414/final-project-CEN3031.git
cd final-project-CEN3031
npm ci
cd login-screen/frontend
npm ci
npm run dev
```

Open the address:

```text
http://127.0.0.1:5173
```

The deployed backend is:

```text
https://nyriu61xvd.execute-api.us-east-1.amazonaws.com
```

## Registration and Login

1. Start the frontend.
2. Choose **Create an account**.
3. Enter a name, email address, and password.
4. Choose **Create account**.
5. Sign in with the registered email and password.

For local development, the browser connects directly to the Express server instead of API Gateway and Lambda.

## Known Limitations

- Weather forecasts are obtained from the National Weather Service and may not cover every location outside the United States.
- Login JWTs expire after two hours.
- No password-reset flow is implemented.
- The frontend must be run locally; this repository does not document or verify a separately deployed frontend URL.
- A backend RDS/AWS configuration is only available to maintainers who already have the required environment; credentials are not included in this repository.

## Team Members

- Jenish Patel
- Adib Teske
- Larry Shannon
- Sebastian Mejia

## External Documentation and Dependencies

- [React documentation](https://react.dev/)
- [Vite documentation](https://vite.dev/)
- [Vitest documentation](https://vitest.dev/)
- [Testing Library documentation](https://testing-library.com/docs/react-testing-library/intro/)
- [Express documentation](https://expressjs.com/)
- [MySQL 2 npm package](https://www.npmjs.com/package/mysql2)
- [bcryptjs npm package](https://www.npmjs.com/package/bcryptjs)
- [jsonwebtoken npm package](https://www.npmjs.com/package/jsonwebtoken)
- [serverless-http npm package](https://www.npmjs.com/package/serverless-http)
- [National Weather Service API](https://www.weather.gov/documentation/services-web-api)
- [Open-Meteo geocoding](https://open-meteo.com/en/docs/geocoding-api)
- [AWS API Gateway](https://docs.aws.amazon.com/apigateway/)
- [AWS Lambda](https://docs.aws.amazon.com/lambda/)
- [Amazon RDS for MySQL](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_MySQL.html)
