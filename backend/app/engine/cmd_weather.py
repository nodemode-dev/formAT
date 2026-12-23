from app.engine import events, weather
from app.engine.commands import CommandError, command


@command("weather.now", "Local weather", mutates=False,
         description="What the forecast says is falling now at the place the person chose for local weather in chats: weather (off, snow, rain, thunder, fog or fireflies), level, words, when it was last read and a note when MET Norway did not answer. Asks MET Norway only when the kept forecast has run out, and nobody while no place is chosen. Set the place with weather.find and weather.setPlace.")
def now() -> dict:
    return weather.now()


@command("weather.find", "Find a place for local weather", {"place": {"type": "string", "required": True, "description": "a town, a town with its region or country such as Springfield, Illinois, or coordinates such as 60.4, 5.3"}}, mutates=False,
         description="Looks a town up in the list that ships with FormAT (about 7,300 towns, nothing is sent anywhere) and returns up to eight matches, the best first, with their name and their coordinates rounded to one decimal, and a note when nothing fits. Pass one to weather.setPlace.")
def find(place: str) -> dict:
    return weather.find(place)


@command("weather.setPlace", "Choose the place for local weather",
         {"name": {"type": "string", "required": True, "description": "the name to show"}, "lat": {"type": "number", "required": True}, "lon": {"type": "number", "required": True}},
         description="Keeps one place, its name and its coordinates rounded to one decimal (about 11 km), for local weather in chats. weather.now then reads its forecast from MET Norway; weather.clearPlace forgets it.")
def set_place(name: str, lat: float, lon: float) -> dict:
    try:
        spot = weather.set_place(name, float(lat), float(lon))
    except weather.WeatherError as exc:
        raise CommandError(str(exc)) from None
    events.publish("weather.changed")
    return {"place": spot}


@command("weather.clearPlace", "Forget the place for local weather",
         description="Forgets the place chosen for local weather and the forecast kept for it, so nobody is asked about it again.")
def clear_place() -> dict:
    weather.clear_place()
    events.publish("weather.changed")
    return {"place": None}
