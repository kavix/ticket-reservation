package com.example.ticketreservation.dto;

import com.example.ticketreservation.model.ReservationStatus;

import java.math.BigDecimal;
import java.time.Instant;

public record ReservationResponse(
        String id,
        String reservationCode,
        String eventId,
        String eventName,
        String customerId,
        String customerUsername,
        int seats,
        BigDecimal totalAmount,
        ReservationStatus status,
        Instant createdAt
) {
}
