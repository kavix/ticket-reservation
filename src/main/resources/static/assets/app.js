const state = {
    token: localStorage.getItem('th_token') || null,
    user: JSON.parse(localStorage.getItem('th_user') || 'null'),
    events: []
};

const DEMO_ACCOUNTS = {
    customer: { username: 'customer', password: 'customer123' },
    organizer: { username: 'organizer', password: 'organizer123' },
    admin: { username: 'admin', password: 'admin123' }
};

/* ---------- API (same origin, so it works on localhost, LAN IP and ngrok) ---------- */
async function api(path, { method = 'GET', body, token = state.token } = {}) {
    const headers = { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { /* not JSON */ }
    if (!res.ok) {
        if (res.status === 401 && token === state.token && state.token && !path.startsWith('/api/auth/')) {
            logout('Session expired or token rejected - please log in again.');
        }
        const err = new Error((data && data.message) || ('HTTP ' + res.status));
        err.status = res.status;
        throw err;
    }
    return data;
}

/* ---------- Toast & Theme ---------- */
function showToast(msg, type = 'success') {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = `toast ${type}`;
    setTimeout(() => el.classList.add('hidden'), 3500);
}

document.getElementById('themeToggle').addEventListener('click', () => {
    document.body.classList.toggle('dark');
    localStorage.setItem('th_theme', document.body.classList.contains('dark') ? 'dark' : 'light');
});
if (localStorage.getItem('th_theme') === 'dark') document.body.classList.add('dark');

/* ---------- Auth ---------- */
document.querySelectorAll('[data-auth-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('[data-auth-tab]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const isLogin = btn.dataset.authTab === 'login';
        document.getElementById('loginForm').classList.toggle('hidden', !isLogin);
        document.getElementById('registerForm').classList.toggle('hidden', isLogin);
    });
});

document.querySelectorAll('[data-demo]').forEach(btn => {
    btn.addEventListener('click', () => {
        const creds = DEMO_ACCOUNTS[btn.dataset.demo];
        document.getElementById('loginUsername').value = creds.username;
        document.getElementById('loginPassword').value = creds.password;
    });
});

document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
        const data = await api('/api/auth/login', {
            method: 'POST',
            body: {
                username: document.getElementById('loginUsername').value.trim(),
                password: document.getElementById('loginPassword').value
            },
            token: null
        });
        state.token = data.token;
        state.user = { username: data.username, fullName: data.fullName, role: data.role };
        localStorage.setItem('th_token', state.token);
        localStorage.setItem('th_user', JSON.stringify(state.user));
        showToast(`Welcome, ${data.fullName}!`);
        renderApp();
    } catch (err) {
        showToast(err.message, 'error');
    }
});

document.getElementById('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
        await api('/api/auth/register', {
            method: 'POST',
            body: {
                fullName: document.getElementById('regFullName').value.trim(),
                username: document.getElementById('regUsername').value.trim(),
                password: document.getElementById('regPassword').value
            },
            token: null
        });
        showToast('Registration successful! Please log in.');
        document.querySelector('[data-auth-tab="login"]').click();
    } catch (err) {
        showToast(err.message, 'error');
    }
});

function logout(reason) {
    state.token = null;
    state.user = null;
    localStorage.removeItem('th_token');
    localStorage.removeItem('th_user');
    if (reason) showToast(reason, 'error');
    renderApp();
}

document.getElementById('logoutBtn').addEventListener('click', () => logout());

/* ---------- Navigation ---------- */
document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const view = btn.dataset.view;
        document.querySelectorAll('.view-panel').forEach(p => p.classList.add('hidden'));
        document.getElementById(view + 'View').classList.remove('hidden');
        if (view === 'events') loadEvents();
        if (view === 'reservations') loadReservations();
        if (view === 'admin') loadAdmin();
        if (view === 'jwt') renderJwtInspector();
    });
});

function renderApp() {
    const loggedIn = Boolean(state.token && state.user);
    document.getElementById('authView').classList.toggle('hidden', loggedIn);
    document.getElementById('appView').classList.toggle('hidden', !loggedIn);
    document.getElementById('userBadge').classList.toggle('hidden', !loggedIn);

    if (!loggedIn) return;

    document.getElementById('userDisplay').textContent = `${state.user.fullName} (${state.user.username})`;
    document.getElementById('roleBadge').textContent = state.user.role;

    const isAdmin = state.user.role === 'ADMIN';
    const isStaff = isAdmin || state.user.role === 'ORGANIZER';

    document.querySelectorAll('.admin-only').forEach(el => el.classList.toggle('hidden', !isAdmin));
    document.querySelectorAll('.staff-only').forEach(el => el.classList.toggle('hidden', !isStaff));

    loadEvents();
}

/* ---------- Events ---------- */
async function loadEvents(keyword = '') {
    try {
        const q = keyword ? `?keyword=${encodeURIComponent(keyword)}` : '';
        state.events = await api('/api/events' + q);
        renderEvents();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

document.getElementById('searchBtn').addEventListener('click', () => {
    loadEvents(document.getElementById('eventSearch').value.trim());
});

function renderEvents() {
    const grid = document.getElementById('eventsGrid');
    if (!state.events.length) {
        grid.innerHTML = '<p class="muted">No events found.</p>';
        return;
    }

    const role = state.user.role;
    const isAdmin = role === 'ADMIN';
    const isOrganizer = role === 'ORGANIZER';
    const isCustomer = role === 'CUSTOMER';

    grid.innerHTML = state.events.map(ev => {
        const booked = ev.totalSeats - ev.availableSeats;
        const pct = ev.totalSeats > 0 ? Math.round((booked / ev.totalSeats) * 100) : 0;
        const canEdit = isAdmin || (isOrganizer && ev.organizerUsername === state.user.username);

        return `
        <div class="card">
            <h3>${escapeHtml(ev.name)}</h3>
            <p class="muted">${escapeHtml(ev.venue)} • ${new Date(ev.eventDate).toLocaleString()}</p>
            <p style="margin-top:0.4rem">${escapeHtml(ev.description || '')}</p>
            <p style="margin-top:0.5rem"><strong>LKR ${ev.ticketPrice}</strong></p>
            <div class="seat-meter">
                <div class="muted">${ev.availableSeats} / ${ev.totalSeats} seats available (${pct}% booked)</div>
                <div class="meter-bar"><div class="meter-fill" style="width:${pct}%"></div></div>
            </div>
            <div class="actions-row">
                ${isCustomer ? `
                    <input type="number" min="1" max="10" value="1" id="seats-${ev.id}" style="width:65px">
                    <button class="btn btn-primary btn-sm" onclick="bookEvent('${ev.id}')">Book</button>
                ` : ''}
                ${canEdit ? `<button class="btn btn-outline btn-sm" onclick="openEventModal('${ev.id}')">Edit</button>` : ''}
                ${isAdmin ? `<button class="btn btn-danger btn-sm" onclick="deleteEvent('${ev.id}')">Delete</button>` : ''}
            </div>
        </div>`;
    }).join('');
}

window.bookEvent = async (eventId) => {
    const seats = parseInt(document.getElementById('seats-' + eventId).value, 10);
    try {
        await api('/api/reservations', { method: 'POST', body: { eventId, seats } });
        showToast(`Booked ${seats} seat(s)!`);
        loadEvents(document.getElementById('eventSearch').value.trim());
    } catch (err) {
        showToast(err.message, 'error');
    }
};

window.deleteEvent = async (id) => {
    if (!confirm('Delete this event?')) return;
    try {
        await api('/api/events/' + id, { method: 'DELETE' });
        showToast('Event deleted');
        loadEvents();
    } catch (err) {
        showToast(err.message, 'error');
    }
};

document.getElementById('newEventBtn').addEventListener('click', () => openEventModal(null));

window.openEventModal = (id) => {
    const ev = id ? state.events.find(e => e.id === id) : null;
    document.getElementById('modalTitle').textContent = ev ? 'Edit Event' : 'Create Event';
    document.getElementById('modalBody').innerHTML = `
        <form id="eventForm" class="form">
            <label>Event Name <input id="evName" required value="${ev ? escapeHtml(ev.name) : ''}"></label>
            <label>Description <input id="evDesc" value="${ev ? escapeHtml(ev.description || '') : ''}"></label>
            <label>Venue <input id="evVenue" required value="${ev ? escapeHtml(ev.venue) : ''}"></label>
            <label>Date & Time <input id="evDate" type="datetime-local" required value="${ev ? ev.eventDate.slice(0, 16) : ''}"></label>
            <label>Total Seats <input id="evSeats" type="number" min="1" required value="${ev ? ev.totalSeats : 20}"></label>
            <label>Ticket Price (LKR) <input id="evPrice" type="number" step="0.01" min="0" required value="${ev ? ev.ticketPrice : 1500}"></label>
            <button type="submit" class="btn btn-primary">${ev ? 'Save Changes' : 'Create Event'}</button>
        </form>`;
    openModal();
    document.getElementById('eventForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const body = {
            name: document.getElementById('evName').value.trim(),
            description: document.getElementById('evDesc').value.trim(),
            venue: document.getElementById('evVenue').value.trim(),
            eventDate: document.getElementById('evDate').value + ':00Z',
            totalSeats: parseInt(document.getElementById('evSeats').value, 10),
            ticketPrice: parseFloat(document.getElementById('evPrice').value)
        };
        try {
            if (ev) {
                await api('/api/events/' + ev.id, { method: 'PUT', body });
                showToast('Event updated');
            } else {
                await api('/api/events', { method: 'POST', body });
                showToast('Event created');
            }
            closeModal();
            loadEvents();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
};

/* ---------- Reservations ---------- */
document.getElementById('refreshReservationsBtn').addEventListener('click', loadReservations);

async function loadReservations() {
    const isCustomer = state.user.role === 'CUSTOMER';
    document.getElementById('reservationsTitle').textContent = isCustomer ? 'My Reservations' : 'Reservations';
    try {
        const list = await api(isCustomer ? '/api/reservations/my' : '/api/reservations');
        const container = document.getElementById('reservationsList');
        if (!list.length) {
            container.innerHTML = '<p class="muted">No reservations found.</p>';
            return;
        }
        container.innerHTML = list.map(r => `
            <div class="card item-row">
                <div>
                    <strong>${escapeHtml(r.eventName)}</strong> <span class="badge ${r.status}">${r.status}</span>
                    <div class="muted">Code: ${r.reservationCode} • Customer: ${escapeHtml(r.customerUsername)} • Seats: ${r.seats} • Total: LKR ${r.totalAmount}</div>
                </div>
                ${r.status === 'CONFIRMED' && (isCustomer || state.user.role === 'ADMIN') ? `
                    <div class="actions-row" style="margin-top:0">
                        <input type="number" min="1" max="10" value="${r.seats}" id="res-seats-${r.id}" style="width:65px">
                        <button class="btn btn-outline btn-sm" onclick="updateReservation('${r.id}')">Update</button>
                        <button class="btn btn-danger btn-sm" onclick="cancelReservation('${r.id}')">Cancel</button>
                    </div>
                ` : ''}
            </div>`).join('');
    } catch (err) {
        showToast(err.message, 'error');
    }
}

window.updateReservation = async (id) => {
    const seats = parseInt(document.getElementById('res-seats-' + id).value, 10);
    try {
        await api('/api/reservations/' + id, { method: 'PUT', body: { seats } });
        showToast('Reservation updated');
        loadReservations();
    } catch (err) {
        showToast(err.message, 'error');
    }
};

window.cancelReservation = async (id) => {
    if (!confirm('Cancel this reservation?')) return;
    try {
        await api('/api/reservations/' + id, { method: 'DELETE' });
        showToast('Reservation cancelled');
        loadReservations();
    } catch (err) {
        showToast(err.message, 'error');
    }
};

/* ---------- Admin ---------- */
document.getElementById('refreshUsersBtn').addEventListener('click', loadAdmin);

async function loadAdmin() {
    try {
        const [stats, users] = await Promise.all([
            api('/api/admin/stats'),
            api('/api/admin/users')
        ]);
        document.getElementById('statsGrid').innerHTML = `
            <div class="card stat-card"><div class="stat-value">${stats.totalUsers}</div><div class="muted">Users</div></div>
            <div class="card stat-card"><div class="stat-value">${stats.totalEvents}</div><div class="muted">Events</div></div>
            <div class="card stat-card"><div class="stat-value">${stats.totalTicketsSold}</div><div class="muted">Tickets Sold</div></div>
            <div class="card stat-card"><div class="stat-value">LKR ${stats.totalRevenue}</div><div class="muted">Revenue</div></div>
        `;
        document.getElementById('usersList').innerHTML = users.map(u => `
            <div class="card item-row">
                <div>
                    <strong>${escapeHtml(u.fullName)}</strong> (@${escapeHtml(u.username)})
                    <span class="badge">${u.role}</span>
                </div>
                <div class="actions-row" style="margin-top:0">
                    <button class="btn btn-outline btn-sm" onclick="openUserModal('${u.id}', '${escapeHtml(u.fullName)}', '${u.role}')">Edit</button>
                    <button class="btn btn-danger btn-sm" onclick="deleteUser('${u.id}')">Delete</button>
                </div>
            </div>`).join('');
    } catch (err) {
        showToast(err.message, 'error');
    }
}

window.openUserModal = (id, fullName, role) => {
    document.getElementById('modalTitle').textContent = 'Edit User';
    document.getElementById('modalBody').innerHTML = `
        <form id="userForm" class="form">
            <label>Full Name <input id="uFullName" required value="${fullName}"></label>
            <label>Role
                <select id="uRole">
                    <option value="CUSTOMER" ${role === 'CUSTOMER' ? 'selected' : ''}>CUSTOMER</option>
                    <option value="ORGANIZER" ${role === 'ORGANIZER' ? 'selected' : ''}>ORGANIZER</option>
                    <option value="ADMIN" ${role === 'ADMIN' ? 'selected' : ''}>ADMIN</option>
                </select>
            </label>
            <label>New Password (optional) <input id="uPass" type="password" minlength="6" placeholder="Leave blank to keep current"></label>
            <button type="submit" class="btn btn-primary">Save User</button>
        </form>`;
    openModal();
    document.getElementById('userForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const body = {
            fullName: document.getElementById('uFullName').value.trim(),
            role: document.getElementById('uRole').value
        };
        const pass = document.getElementById('uPass').value;
        if (pass) body.password = pass;
        try {
            await api('/api/admin/users/' + id, { method: 'PUT', body });
            showToast('User updated');
            closeModal();
            loadAdmin();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
};

window.deleteUser = async (id) => {
    if (!confirm('Delete this user?')) return;
    try {
        await api('/api/admin/users/' + id, { method: 'DELETE' });
        showToast('User deleted');
        loadAdmin();
    } catch (err) {
        showToast(err.message, 'error');
    }
};

/* ---------- JWT Inspector ---------- */
function renderJwtInspector() {
    if (!state.token) return;
    document.getElementById('jwtRaw').value = state.token;
    const parts = state.token.split('.');
    try {
        document.getElementById('jwtHeader').textContent = JSON.stringify(JSON.parse(atob(parts[0])), null, 2);
        document.getElementById('jwtPayloadEdit').value = JSON.stringify(JSON.parse(atob(parts[1])), null, 2);
    } catch (e) {
        document.getElementById('jwtHeader').textContent = 'Invalid JWT format';
    }
    document.getElementById('tamperResult').classList.add('hidden');
}

document.getElementById('tamperTestBtn').addEventListener('click', async () => {
    const parts = state.token.split('.');
    const tamperedPayload = btoa(document.getElementById('jwtPayloadEdit').value)
        .replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const tamperedToken = `${parts[0]}.${tamperedPayload}.${parts[2]}`;
    const resBox = document.getElementById('tamperResult');
    resBox.classList.remove('hidden');
    try {
        await api('/api/events', { token: tamperedToken });
        resBox.textContent = 'Unexpectedly succeeded!';
    } catch (err) {
        resBox.textContent = `Server rejected tampered token!\nHTTP ${err.status}: ${err.message}`;
    }
});

/* ---------- Modal & Utils ---------- */
function openModal() { document.getElementById('modalBackdrop').classList.remove('hidden'); }
function closeModal() { document.getElementById('modalBackdrop').classList.add('hidden'); }
document.getElementById('modalClose').addEventListener('click', closeModal);

function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

renderApp();
