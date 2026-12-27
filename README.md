<div align="center">

# EcoCycle — Server

### REST API and backend services for the EcoCycle platform

A modular backend for authentication, waste collection, recycling, payments, and AI-powered waste-management assistance.

[![Node.js](https://img.shields.io/badge/Node.js-Backend-339933?logo=node.js)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express)](https://expressjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript)](https://www.typescriptlang.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Database-47A248?logo=mongodb)](https://www.mongodb.com/)
[![Deployment](https://img.shields.io/badge/Deployment-Render-46E3B7?logo=render)](https://render.com/)

**Live API:** https://ecocycle-server-7ps0.onrender.com

</div>

---

## Overview

EcoCycle Server is the backend API for the EcoCycle waste-management platform. It provides the services used by the client application to manage users, waste categories, service areas, collection requests, operator workflows, recycling information, payments, notifications, and AI assistance.

The server is built with Express and TypeScript and uses MongoDB for persistent data storage. Better Auth handles authentication, while role-based authorization protects privileged operations.

## Application Resources

| Resource           | URL                                                  |
| ------------------ | ---------------------------------------------------- |
| Production API     | https://ecocycle-server-7ps0.onrender.com            |
| Health check       | https://ecocycle-server-7ps0.onrender.com/api/health |
| Client application | https://ecocycle-client-site.vercel.app              |
| Server repository  | https://github.com/nissumoncode/ecocycle-server      |
| Client repository  | https://github.com/nissumoncode/ecocycle-client      |

## Core Capabilities

### Authentication and Authorization

- Better Auth integration.
- Email and password authentication.
- Optional Google OAuth configuration.
- JWT plugin integration.
- Trusted frontend origins.
- Role-based access for `admin`, `operator`, and `customer`.

### Waste Management

- Waste-category information and pricing.
- Service-area data.
- Collection-request processing.
- Operator assignment and collection workflows.
- Collection weight and fee-related processing.
- Recycling information and records.

### Payments

- Stripe Checkout integration.
- USD payment processing.
- Stripe webhook handling.
- Payment status updates and verification.
- Protection against duplicate payment processing.

### AI Assistant

- Server-side integration with Google Gemini.
- Waste-category explanations and suggestions.
- Recycling guidance for common materials.
- Platform waste-management guidance.
- Waste-reduction tips and general recycling assistance.

### Supporting Services

- Cloudinary integration for image assets.
- In-app notification functionality.
- Request validation and centralized error handling.
- CORS configuration and security headers.
- Rate limiting and HTTP request logging.

## Technology Stack

| Technology    | Purpose                               |
| ------------- | ------------------------------------- |
| Node.js       | JavaScript runtime                    |
| Express 5     | HTTP server and API framework         |
| TypeScript    | Type-safe backend development         |
| MongoDB       | Primary database                      |
| Mongoose      | MongoDB object modeling               |
| Better Auth   | Authentication and session management |
| Stripe        | Payment processing                    |
| Google Gemini | AI assistant integration              |
| Cloudinary    | Image hosting and management          |
| Helmet        | HTTP security headers                 |
| Morgan        | HTTP request logging                  |
| Render        | Production hosting                    |

## Getting Started

### Prerequisites

- Node.js
- npm
- MongoDB database
- Git
- Stripe account for payment development
- Cloudinary account for image functionality
- Gemini API key for AI functionality

### 1. Clone the repository

```bash
git clone https://github.com/nissumoncode/ecocycle-server.git
cd ecocycle-server
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the project root.

```env
# Application
NODE_ENV=development
PORT=5000
FRONTEND_URL=http://localhost:3000

# Database
DATABASE_URL=

# Better Auth
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:5000

# Google OAuth
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# Cloudinary
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

# Stripe
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=

# Gemini AI
GEMINI_API_KEY=

# Optional JWT configuration
JWT_SECRET=
```

Fill in the values using your own service credentials.

> Never commit `.env` or publish secret values. Use the deployment provider’s environment-variable settings for production.

### 4. Run the development server

```bash
npm run dev
```

The default local API address is:

[http://localhost:5000](http://localhost:5000)

### 5. Build the application

```bash
npm run build
```

### 6. Start the production server

```bash
npm run start
```

## API

API routes are mounted under the `/api` prefix.

### Health Check

```http
GET /api/health
```

Production:

https://ecocycle-server-7ps0.onrender.com/api/health

### Waste Categories

```http
GET /api/categories
```

Production:

https://ecocycle-server-7ps0.onrender.com/api/categories

### API Response Convention

Successful API responses use the following general structure:

```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": {}
}
```

Error responses include a success indicator and a descriptive message. Individual endpoints may require authentication and a specific role.

## Authentication and Security

The server uses Better Auth for authentication and session handling.

Supported application roles:

| Role       | Responsibility                 |
| ---------- | ------------------------------ |
| `admin`    | Platform administration        |
| `operator` | Assigned collection operations |
| `customer` | Customer-facing waste services |

Security-related configuration includes:

- Trusted frontend origins.
- Secure production cookie attributes.
- Role-based authorization.
- Login and registration rate limiting.
- Helmet security headers.
- Request validation.
- Centralized error handling.

Configured frontend origins:

**Production**

```text
https://ecocycle-client-site.vercel.app
```

**Local development**

```text
http://localhost:3000
```

The production frontend and backend URLs must match the deployment configuration.

## Stripe Webhooks

Stripe sends payment events to the backend webhook endpoint:

```text
https://ecocycle-server-7ps0.onrender.com/api/payments/webhook
```

The webhook signing secret is configured through:

```env
STRIPE_WEBHOOK_SECRET=
```

For local webhook development, Stripe CLI can forward the relevant event:

```bash
stripe listen --events checkout.session.completed --forward-to http://localhost:5000/api/payments/webhook
```

Keep Stripe secret keys and webhook signing secrets on the server only.

## AI Configuration

The AI assistant uses Google Gemini through the backend. Configure the API key in the server environment:

```env
GEMINI_API_KEY=
```

The key must never be exposed in client-side code or committed to source control.

## Deployment

The backend is deployed on **Render** and connected to the GitHub repository.

Typical deployment flow:

1. Push the intended changes to the GitHub `main` branch.
2. Render detects the new commit.
3. Render installs dependencies and runs the configured build command.
4. The service starts with production environment variables.
5. Verify the deployment using the health-check endpoint.

Production API:

https://ecocycle-server-7ps0.onrender.com

The production environment must have all required database, authentication, CORS, Cloudinary, Gemini, and Stripe configuration values.

## Development Guidelines

- Keep business logic organized by module.
- Validate incoming data before processing it.
- Enforce authorization on protected endpoints.
- Keep secrets in environment variables.
- Preserve consistent API response conventions.
- Handle errors centrally and avoid leaking sensitive details.
- Keep payment verification on the server.
- Make focused changes that preserve existing application behavior.

## Related Project

**EcoCycle Client:** https://github.com/nissumoncode/ecocycle-client

---

<div align="center">

**EcoCycle — Building cleaner communities through smarter waste management.**

</div>
