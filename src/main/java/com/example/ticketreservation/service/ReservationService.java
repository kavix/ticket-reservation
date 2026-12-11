package com.example.ticketreservation.service;

import com.example.ticketreservation.dto.ReservationRequest;
import com.example.ticketreservation.dto.ReservationResponse;
import com.example.ticketreservation.dto.ReservationUpdateRequest;
import com.example.ticketreservation.exception.ApiException;
import com.example.ticketreservation.model.AppUser;
import com.example.ticketreservation.model.Event;
import com.example.ticketreservation.model.Reservation;
import com.example.ticketreservation.model.ReservationStatus;
import com.example.ticketreservation.repository.EventRepository;
import com.example.ticketreservation.repository.ReservationRepository;
import com.example.ticketreservation.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ReservationService {

    private final ReservationRepository reservationRepository;
    private final EventRepository eventRepository;
    private final UserRepository userRepository;
    private final EventService eventService;

    public ReservationResponse createReservation(ReservationRequest request, String customerUsername) {
        AppUser customer = userRepository.findByUsername(customerUsername)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Customer not found"));

        Event event = eventService.reserveSeats(request.eventId(), request.seats());

        try {
            Reservation reservation = Reservation.builder()
                    .reservationCode(generateReservationCode())
                    .eventId(event.getId())
                    .eventName(event.getName())
                    .customerId(customer.getId())
                    .customerUsername(customer.getUsername())
                    .seats(request.seats())
                    .totalAmount(event.getTicketPrice().multiply(BigDecimal.valueOf(request.seats())))
                    .status(ReservationStatus.CONFIRMED)
                    .build();

            return toResponse(reservationRepository.save(reservation));
        } catch (RuntimeException ex) {
            eventService.releaseSeats(request.eventId(), request.seats());
            throw ex;
        }
    }

    public List<ReservationResponse> getMyReservations(String customerUsername) {
        AppUser customer = userRepository.findByUsername(customerUsername)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Customer not found"));

        return reservationRepository.findByCustomerId(customer.getId()).stream()
                .map(this::toResponse)
                .toList();
    }

    public List<ReservationResponse> getReservations(String username, boolean isAdmin) {
        if (isAdmin) {
            return reservationRepository.findAll().stream()
                    .map(this::toResponse)
                    .toList();
        }

        AppUser organizer = userRepository.findByUsername(username)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Organizer not found"));

        List<String> eventIds = eventRepository.findByOrganizerId(organizer.getId()).stream()
                .map(Event::getId)
                .toList();

        if (eventIds.isEmpty()) {
            return List.of();
        }

        return reservationRepository.findByEventIdIn(eventIds).stream()
                .map(this::toResponse)
                .toList();
    }

    public ReservationResponse cancelReservation(String id, String username, boolean isAdmin) {
        Reservation reservation = reservationRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Reservation not found: " + id));

        if (!isAdmin && !reservation.getCustomerUsername().equals(username)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only cancel your own reservations");
        }

        if (reservation.getStatus() == ReservationStatus.CANCELLED) {
            throw new ApiException(HttpStatus.CONFLICT, "Reservation is already cancelled");
        }

        reservation.setStatus(ReservationStatus.CANCELLED);
        Reservation saved = reservationRepository.save(reservation);
        eventService.releaseSeats(reservation.getEventId(), reservation.getSeats());
        return toResponse(saved);
    }

    public ReservationResponse updateReservation(String id, ReservationUpdateRequest request, String username, boolean isAdmin) {
        Reservation reservation = reservationRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Reservation not found: " + id));

        if (!isAdmin && !reservation.getCustomerUsername().equals(username)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only update your own reservations");
        }

        if (reservation.getStatus() == ReservationStatus.CANCELLED) {
            throw new ApiException(HttpStatus.CONFLICT, "Cannot update a cancelled reservation");
        }

        int newSeats = request.getSeats();
        int diff = newSeats - reservation.getSeats();

        Event event;
        if (diff > 0) {
            event = eventService.reserveSeats(reservation.getEventId(), diff);
        } else if (diff < 0) {
            eventService.releaseSeats(reservation.getEventId(), -diff);
            event = eventRepository.findById(reservation.getEventId())
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Event not found"));
        } else {
            return toResponse(reservation);
        }

        reservation.setSeats(newSeats);
        reservation.setTotalAmount(event.getTicketPrice().multiply(BigDecimal.valueOf(newSeats)));
        return toResponse(reservationRepository.save(reservation));
    }

    private String generateReservationCode() {
        return "TKT-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase();
    }

    private ReservationResponse toResponse(Reservation reservation) {
        return new ReservationResponse(
                reservation.getId(),
                reservation.getReservationCode(),
                reservation.getEventId(),
                reservation.getEventName(),
                reservation.getCustomerId(),
                reservation.getCustomerUsername(),
                reservation.getSeats(),
                reservation.getTotalAmount(),
                reservation.getStatus(),
                reservation.getCreatedAt()
        );
    }
}
