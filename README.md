# Secure Ticket Reservation System

Spring Boot 3 + Spring Security 6 + JWT Authentication + MongoDB REST API for Lab Sheet 08 (COSC 32133 / BECS 32263).

## Tech Stack

- Java 17
- Spring Boot 3.2.12
- Spring Security 6 + JJWT 0.11.5 (HS384)
- Spring Data MongoDB (`MongoRepository` & `MongoTemplate` atomic updates)
- Lombok & Jakarta Bean Validation

## Default Seeded Accounts

| Username  | Password     | Role      |
|-----------|--------------|-----------|
| admin     | admin123     | ADMIN     |
| organizer | organizer123 | ORGANIZER |
| customer  | customer123  | CUSTOMER  |

## Run Locally

1. Start MongoDB using Docker Compose (or use your local MongoDB on `localhost:27017` / Atlas URI in `src/main/resources/application.properties`):
   ```bash
   docker compose up -d
   ```
2. Start the application:
   ```bash
   mvn spring-boot:run
   ```
3. The database `ticket_reservation_db` is initialized with `users`, `events`, and `reservations` collections.
