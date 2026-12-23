import type { Weather } from '../weather/choice';
import { lines } from './say';

export const BY_WEATHER: Partial<Record<Weather, string[]>> = {
  snow: lines(`
    Snow day, {name}?
    Go on, {name}, roll a snowball
    Mind the drift, {name}
    You'll dig this greeting out, {name}
    Mittens off, {name}, typing needs fingers
    Flake it till you make it, {name}
    Snowed in with a good question, {name}?
    Hot chocolate and a hard problem, {name}
    There's snow place like a new chat, {name}
    The message box needs a shovel, {name}
    Cold outside, warm keyboard, {name}
    Snowball's chance, {name}? I like those odds
  `),
  rain: lines(`
    Rainy day, {name}. Good for thinking
    Mind the puddle, {name}
    Forgot your umbrella, {name}? Use the pointer
    Pitter patter, big ideas, {name}
    Perfect weather for staying in, {name}
    The ducks think this is glorious, {name}
    Raining ideas, {name}?
    Every drop counts, {name}
    A brainstorm, {name}? Fitting
    Wellies on, {name}?
    Dry in here, {name}. What's up?
    Let it pour, {name}. We've got tea
  `),
  hail: lines(`
    Mind your head, {name}
    What the hail, {name}?
    Hail and hearty, {name}?
    Ice of you to drop by, {name}
    Knock knock, says the roof, {name}
    That's not me typing, {name}, that's the hail
    Free marbles, {name}. Help yourself
    Somebody up there is spilling the ice, {name}
    Hail, {name}. What are we after?
    Good thing the message box is sturdy, {name}
    Tap, tap, tap. Your turn, {name}
    A small ice age, {name}. What's the plan?
  `),
  thunder: lines(`
    Storm's a long way off, {name}. We're fine in here
    Big sky today, {name}
    Count the seconds, {name}. Then ask
    A rumble of an idea, {name}?
    Brainstorm weather, {name}
    Clouds up there, clear heads down here, {name}
    Batten down the browser tabs, {name}
    Something's brewing, {name}. Is it you?
    Best seat in the storm, {name}
    The sky's thinking out loud, {name}
    Bolt of inspiration, {name}?
    Let it grumble, {name}. What have you got?
  `),
  fog: lines(`
    Can't see the hills, {name}, but I can see you
    Foggy on the details, {name}?
    Wipe a window, {name}, and have a look
    Draw something on the glass, {name}
    Let's clear something up, {name}
    The plot thickens, {name}, and so does the fog
    Misty out, {name}. What's the way forward?
    Hazy idea, {name}? Those are welcome
    Slow down, lights on, {name}. Where to?
    Write your name on the window, {name}
    The horizon's gone, {name}. Pick any direction
    I mist you, {name}
  `),
  leaves: lines(`
    Turning over a new leaf, {name}?
    Careful, {name}, I just raked this
    Kick the pile, {name}. You know you want to
    Fall in, {name}
    The trees are clearing their backlog, {name}
    Something's snuffling in the leaves, {name}
    Leaf it to me, {name}
    Jumper weather, {name}. What's cooking?
    Every leaf's a loose end, {name}. Which one first?
    Golden hour all day, {name}
    Somebody should sweep that up, {name}. Not us
    Branching out today, {name}?
  `),
  blossom: lines(`
    Something in bloom, {name}?
    Petals on the water, {name}. Take a second
    It only lasts a week, {name}. Lucky timing
    Ideas are budding, {name}
    Spring in your step, {name}?
    Pink outside, blank page inside, {name}
    The koi came up to say hello, {name}
    The trees dressed up for you, {name}
    Soft landing, {name}. What's first?
    Blossom's out, {name}. Shall we be too?
    A gentle one today, {name}?
    Blooming marvellous to see you, {name}
  `),
  fireflies: lines(`
    Hold still, {name}, they're curious
    A bright idea, {name}?
    The dark has its lights on, {name}
    Little lights, big question, {name}?
    They like you, {name}
    Warm night, {name}. What's glowing?
    The frog says ribbit, {name}. High praise
    Follow the small lights, {name}
    Tiny lanterns, no hurry, {name}
    Even the bugs are bright here, {name}
    Lights are on, {name}, and somebody's home
    One spark is plenty, {name}
  `),
  aurora: lines(`
    The sky's showing its working, {name}
    Solar wind with a sense of colour, {name}
    Stroke the sky, {name}. It answers
    Green means go, {name}
    The north sent its best curtains, {name}
    Look up, {name}. Then type
    A little space weather for you, {name}
    Particles travelled a long way to see you, {name}
    Nature's own dark mode, {name}
    Big sky, small question, {name}? Perfect
    The lights are dancing, {name}. Your lead
    Charged up, {name}?
  `),
  night: lines(`
    Join the dots, {name}. There's a hunter up there
    Wish on something, {name}. One's due any minute
    That moon's the real one tonight, {name}
    Reach for them, {name}. They light up
    Ideas that are light years ahead, {name}
    Star of the show, {name}
    Space is big, {name}. So's the message box
    Your question's written up there somewhere, {name}
    Plenty of room for big thinking, {name}
    Constellation or consolation, {name}? I do both
    Every navigator started like this, {name}
    Out of this world of you to visit, {name}
  `),
  lanterns: lines(`
    Pin a wish on one, {name}
    Let one go, {name}
    Light things rise, {name}
    Up, up and a way with words, {name}
    One lantern per good idea, {name}. It's getting crowded
    Give them a gentle push, {name}
    Something's looking up, {name}
    Warm lights, cool head, {name}
    What are we letting go of, {name}?
    The whole sky's a night light, {name}
    A small glow with your name on it, {name}
    Lift-off, {name}. What's the question?
  `),
  campfire: lines(`
    Pull up a log, {name}
    There's a marshmallow with your name on it, {name}
    Tell me a story, {name}
    Golden brown or proudly burnt, {name}?
    Gather round, {name}. It's just us
    Good company, good crackle, {name}
    Let's burn through that list, {name}
    Stoke it a bit, {name}
    Every good plan smells faintly of smoke, {name}
    Camp rules, {name}: ask anything
    A spark's all we need, {name}
    S'more ideas, {name}?
  `),
  desert: lines(`
    Bring your own shade, {name}
    That tumbleweed's here every day, {name}
    Draw a line in the sand, {name}
    An oasis of a question, {name}?
    Dry humour only, {name}
    Not a mirage, {name}. It really is a blank page
    The cactus says go ahead, {name}. It has a point
    Dune anything nice today, {name}?
    Miles of nothing, {name}. Room for something
    The wind's rewriting the map, {name}
    High noon, {name}. Draw
    Sand in the keyboard, ideas in the head, {name}
  `),
  meadow: lines(`
    Make a wish and blow, {name}
    Somebody's landed on your message box, {name}
    Out standing in a field, {name}
    The butterflies signed your guest book, {name}
    Take your shoes off, {name}. It's that kind of page
    Let's see where the seeds land, {name}
    Fresh air, fresh page, {name}
    Buzzing with something, {name}?
    The grass is greener here, {name}. I checked
    Lie back, {name}. What shape's that cloud?
    Wild idea, {name}? Right place
    A field day for you, {name}
  `),
  sea: lines(`
    Deep thoughts, {name}?
    Hold your breath, {name}. Just kidding
    The fish have made room for you, {name}
    Under the surface is where it gets good, {name}
    The jellyfish go with the flow, {name}. Be like that
    Let's get to the bottom of it, {name}
    Bubbling up with something, {name}?
    Plenty of ideas in the sea, {name}
    Seas the day, {name}
    School's in, {name}. They're very small students
    Pressure's off down here, {name}. Oddly
    Something fishy to look into, {name}?
  `),
  bubbles: lines(`
    Go on, {name}. Pop one
    Every bubble's a small round maybe, {name}
    Handle with care, {name}. Or don't
    Nothing bursts your bubble, {name}. You do the bursting
    Soap opera, episode one, {name}
    Light as an idea, {name}
    Catch one before it's gone, {name}
    Thought bubbles, {name}. Fill one in
    Floating a few ideas, {name}?
    A clean start, {name}
    Bubble trouble, {name}? My favourite kind
    Pop quiz, {name}
  `),
};
