package com.example.ticketreservation.service;

import com.example.ticketreservation.dto.EventRequest;
import com.example.ticketreservation.dto.EventResponse;
import com.example.ticketreservation.exception.ApiException;
import com.example.ticketreservation.model.AppUser;
import com.example.ticketreservation.model.Event;
import com.example.ticketreservation.model.ReservationStatus;
import com.example.ticketreservation.repository.EventRepository;
import com.example.ticketreservation.repository.ReservationRepository;
import com.example.ticketreservation.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class EventService {

    private final EventRepository eventRepository;
    private final ReservationRepository reservationRepository;
    private final UserRepository userRepository;
    private final MongoTemplate mongoTemplate;

    public List<EventResponse> getAllEvents(String search) {
        List<Event> events = (search != null && !search.isBlank())
                ? eventRepository.findByNameContainingIgnoreCase(search.trim())
                : eventRepository.findAll();
        return events.stream().map(this::toResponse).toList();
    }

    public EventResponse getEventById(String id) {
        return toResponse(findEventOrThrow(id));
    }

    public EventResponse createEvent(EventRequest request, String organizerUsername) {
        AppUser organizer = userRepository.findByUsername(organizerUsername)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Organizer not found"));

        Event event = Event.builder()
                .name(request.name())
                .description(request.description())
                .venue(request.venue())
                .eventDate(request.eventDate())
                .totalSeats(request.totalSeats())
                .availableSeats(request.totalSeats())
                .ticketPrice(request.ticketPrice())
                .organizerId(organizer.getId())
                .organizerUsername(organizer.getUsername())
                .build();

        return toResponse(eventRepository.save(event));
    }

    public EventResponse updateEvent(String id, EventRequest request, String username, boolean isAdmin) {
        Event event = findEventOrThrow(id);

        if (!isAdmin && !event.getOrganizerUsername().equals(username)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only edit your own events");
        }

        int bookedSeats = event.getTotalSeats() - event.getAvailableSeats();
        if (request.totalSeats() < bookedSeats) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "Total seats cannot be less than already booked seats (" + bookedSeats + ")"
            );
        }

        event.setName(request.name());
        event.setDescription(request.description());
        event.setVenue(request.venue());
        event.setEventDate(request.eventDate());
        event.setTotalSeats(request.totalSeats());
        event.setAvailableSeats(request.totalSeats() - bookedSeats);
        event.setTicketPrice(request.ticketPrice());

        return toResponse(eventRepository.save(event));
    }

    public void deleteEvent(String id) {
        Event event = findEventOrThrow(id);
        if (reservationRepository.existsByEventIdAndStatus(event.getId(), ReservationStatus.CONFIRMED)) {
            throw new ApiException(HttpStatus.CONFLICT, "Cannot delete event with active reservations");
        }
        eventRepository.delete(event);
    }

    /**
     * Atomically decrements availableSeats only if enough seats remain, preventing double-booking.
     */
    public Event reserveSeats(String eventId, int seats) {
        Query query = Query.query(
                Criteria.where("_id").is(eventId).and("availableSeats").gte(seats)
        );
        Update update = new Update().inc("availableSeats", -seats);

        Event updated = mongoTemplate.findAndModify(
                query,
                update,
                FindAndModifyOptions.options().returnNew(true),
                Event.class
        );

        if (updated == null) {
            if (!eventRepository.existsById(eventId)) {
                throw new ApiException(HttpStatus.NOT_FOUND, "Event not found: " + eventId);
            }
            throw new ApiException(HttpStatus.CONFLICT, "Not enough available seats for this event");
        }
        return updated;
    }

    /**
     * Atomically releases seats back to the event when a reservation is cancelled.
     */
    public void releaseSeats(String eventId, int seats) {
        Query query = Query.query(Criteria.where("_id").is(eventId));
        Update update = new Update().inc("availableSeats", seats);
        mongoTemplate.updateFirst(query, update, Event.class);
    }

    private Event findEventOrThrow(String id) {
        return eventRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Event not found: " + id));
    }

    private EventResponse toResponse(Event event) {
        return new EventResponse(
                event.getId(),
                event.getName(),
                event.getDescription(),
                event.getVenue(),
                event.getEventDate(),
                event.getTotalSeats(),
                event.getAvailableSeats(),
                event.getTicketPrice(),
                event.getOrganizerId(),
                event.getOrganizerUsername()
        );
    }
}
