package com.example.ticketreservation.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.Data;

@Data
public class ReservationUpdateRequest {

    @Min(value = 1, message = "Seats must be at least 1")
    @Max(value = 10, message = "Cannot book more than 10 seats per reservation")
    private int seats;
}
