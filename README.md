# Parkside

A responsive parking-sharing UI built with HTML, CSS and JavaScript. Python's
standard library serves the app; no package installation is required.

## Run

```powershell
python main.py
```

Open http://localhost:8000. Stop the server with Ctrl+C.

Customers can search apartment names or neighbourhoods, select a date and time,
filter hourly prices, compare totals, create a demo profile, reserve spaces and
cancel reservations. Parkers can post their name, apartment, mobile, coordinates,
hourly rate and available hours for a specific date. Reservations must fit inside
that availability; overlapping reservations for the same space or customer mobile
number are blocked in this browser. Mobile matching ignores formatting (spaces,
brackets, hyphens and a leading `+`); use the same country code consistently.
A customer can book multiple spaces at non-overlapping times or on different dates,
including back-to-back bookings. Cancelling a reservation releases that time.

Every page load starts at a required login page asking for name, mobile and a full
12-digit Aadhaar number. Use sample digits only: the Aadhaar input is masked,
checked only for its numeric length, never persisted or transmitted, and cleared
after a valid submission or when leaving the login page. It does not verify identity.
The active demo profile exists only in memory. Parking pages and listing actions
are unavailable until login. Log out clears the active profile and forms and
returns to a blank login page, where another mobile and sample Aadhaar can be
entered. Reloading also requires login, even with older saved profile data.
My bookings and My listings show records matching the logged-in mobile number;
listing contact numbers use that mobile. Saved reservations remain in place after
logout, so changing names or logging in again cannot bypass mobile overlap checks.

The three illustrated example spaces are in Bengaluru and available on the current
date. Prices are in INR and billed hourly (fractional hours are prorated).
Listings are for one car on one date, with no overnight availability.

## Prototype limitations

This is a UI prototype, not a production booking service. Listings and
reservations are saved only in this browser's local storage under
`parkside-demo-v1`. Use sample personal details. There is no verified login, OTP,
backend, payment, live map or notification service. Sample phone numbers must not
be called. Data is shared by demo profiles using the same browser; profile entry
is not an authorization boundary. Concurrency guarantees across devices or tabs
require a backend and transactional booking validation. Clearing the app's local
storage removes demo data.

The interface uses Google Fonts when online, with local system-font fallbacks.
Apartment artwork is generated with CSS; no external image service is needed.
