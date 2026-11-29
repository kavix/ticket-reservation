package com.example.ticketreservation.config;

import com.example.ticketreservation.model.AppUser;
import com.example.ticketreservation.model.Event;
import com.example.ticketreservation.model.Role;
import com.example.ticketreservation.repository.EventRepository;
import com.example.ticketreservation.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Component
@RequiredArgsConstructor
public class DataLoader implements CommandLineRunner {

    private final UserRepository userRepository;
    private final EventRepository eventRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(String... args) {
        if (userRepository.count() == 0) {
            userRepository.save(AppUser.builder()
                    .username("admin")
                    .password(passwordEncoder.encode("admin123"))
                    .fullName("System Administrator")
                    .role(Role.ADMIN)
                    .build());

            AppUser organizer = userRepository.save(AppUser.builder()
                    .username("organizer")
                    .password(passwordEncoder.encode("organizer123"))
                    .fullName("Event Organizer")
                    .role(Role.ORGANIZER)
                    .build());

            userRepository.save(AppUser.builder()
                    .username("customer")
                    .password(passwordEncoder.encode("customer123"))
                    .fullName("Default Customer")
                    .role(Role.CUSTOMER)
                    .build());

            if (eventRepository.count() == 0) {
                eventRepository.saveAll(List.of(
                        Event.builder()
                                .name("Kelaniya Tech Summit 2027")
                                .description("Annual technology and software engineering conference")
                                .venue("University of Kelaniya Auditorium")
                                .eventDate(LocalDateTime.of(2027, 6, 15, 9, 0))
                                .totalSeats(100)
                                .availableSeats(100)
                                .ticketPrice(new BigDecimal("1500"))
                                .organizerId(organizer.getId())
                                .organizerUsername(organizer.getUsername())
                                .build(),
                        Event.builder()
                                .name("Colombo Music Fest")
                                .description("Live outdoor music festival")
                                .venue("Viharamahadevi Open Air Theatre, Colombo")
                                .eventDate(LocalDateTime.of(2027, 8, 20, 18, 30))
                                .totalSeats(50)
                                .availableSeats(50)
                                .ticketPrice(new BigDecimal("2500"))
                                .organizerId(organizer.getId())
                                .organizerUsername(organizer.getUsername())
                                .build()
                ));
            }
        }
    }
}
