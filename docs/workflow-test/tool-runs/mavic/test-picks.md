## Round 0
- C13: Which velocity frame do stick commands use: body frame (forward, right) or ground frame (north, east)? -> Body frame (as the code is now)
- C15: How does the app keep the target lock between detector runs: a separate OpenCV tracker or detector matching? -> Detector matching in core
- C21: Which map library draws the flight box, zones, plan path, world model and history replay? -> Google Maps Compose
- C42: Which provider and exact model ids does each AI call use by default? -> Anthropic for every call
- C59: Are the portfolio and car-demo flights flown as recreational or under Part 107? -> Part 107
- C60: What does the drone do when the controller signal is lost (DJI failsafe setting)? -> Return home

## Round 1
- C16: What battery percentage is the 'warning level' for landing on GPS loss and stopping panorama/time-lapse capture? -> 30 percent
- C18: Where does the phone's position for the distance cap come from in steps 2 to 8, before PhoneLocation in step 9? -> PhoneLocation from step 2
- C19: What does AppWatchdog do, given the 500 ms hover lives in the core executor? -> Watch and hand back
- C33: What point does an orbit circle around? -> Add a center field
- C53: Does the pre-flight checklist screen block Take off? -> Show only
- C63: Where do replay and clip scoring get per-frame lock and box data, which DEC-59 logs don't hold? -> Add a lock line
- C66: Must a flight box be drawn before takeoff outside test mode? -> Optional
- C71: When is the GPS blend used, given the phone is not always with the target? -> Follow me and vehicles
- C77: What height is 'hover 5 m above the phone', given the phone has no altitude? -> 5 m above takeoff level
- C80: Is 'Return' an on-screen button that runs smart return, or the controller's hardware button? -> On-screen Return
- C97: How are saved zones stored so they still line up when a later takeoff point differs? -> Meters from the place center
- C105: Do panorama and time-lapse use drone photos on the card or frames from the live feed? -> Live-feed frames
- C114: Which code records the 720p live feed, and when does it record? -> Whole flight
- C119: What distance counts as 'a moving target left the plan's path'? -> 20 m
- C143: Which files and checks are authoritative for 'done', given the prompts name CLAUDE.md and ARCHITECTURE.md and run app unit tests and lint? -> Include app tests and lint
- C157: How is the flight box (an area to stay inside) represented with world-model NoFly features? -> Outward NoFly strips

