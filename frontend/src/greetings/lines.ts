import type { Weather } from '../weather/choice';

export type Slot ='small' | 'early' | 'morning' | 'midday' | 'afternoon' | 'evening' | 'night';

const lines = (text: string): string[] => text.trim().split('\n').map((l) => l.trim());

export const BY_HOUR: Record<Slot, string[]> = {
  small: lines(`
    Up late, {name}?
    Still up, {name}?
    The moon says hi, {name}
    Can't sleep, {name}?
    Late shift, {name}?
    Quiet hours, loud ideas
    Just us and the fridge hum, {name}
    Is this late or early, {name}?
    The owls saved you a seat, {name}
    Tomorrow called, it can wait
    One more thing before bed, {name}?
    Who needs eight hours, {name}?
    The best bugs come out at night
    Whispering so the neighbours sleep, {name}
    Night owl mode, {name}
    Technically it is tomorrow, {name}
    What's keeping you up, {name}?
    Dim the lights, {name}, let's work
    The Wi-Fi is all yours, {name}
    3 a.m. thoughts welcome here
    Nobody emails at this hour, {name}
    Pyjamas count as business casual
    What did the ceiling tell you, {name}?
    Insomnia, or inspiration, {name}?
    The city's asleep, {name}. What's up?
    Your pillow filed a complaint, {name}
    Midnight oil, freshly topped up
    Did a great idea wake you, {name}?
    Tell me the idea before you forget it
    Somewhere it's lunchtime, {name}
    Counting sheep, or counting commits?
    The stars are out, {name}, and so are we
    Bold of you to be awake, {name}
    Low light, high hopes
    The kettle's the only other one up
    Is it still yesterday, {name}?
    Sleep is a feature, {name}. Later?
    A secret project, {name}?
    Nothing good happens after 2. Prove it wrong?
    The night shift welcomes you, {name}
    Tiptoeing into this one, {name}
    What can't wait until morning, {name}?
    Past your bedtime, {name}?
    The raccoons are also working, {name}
    Let's make this quick and brilliant, {name}
    Dreaming with your eyes open, {name}?
    The world's on mute, {name}
    Go on, {name}, one last question
    Even the cat went to bed, {name}
    A quiet hour, all yours, {name}
    Deep night, deep work
    What's rattling around up there, {name}?
    Moonlighting, {name}?
    You, me and a blinking cursor, {name}
  `),
  early: lines(`
    Up before the birds, {name}?
    Early start, {name}?
    The sun's not even dressed yet, {name}
    First one in, {name}
    Dawn patrol, {name}
    Coffee first, or straight in, {name}?
    Beat the alarm, {name}?
    The day hasn't seen you coming, {name}
    You're early, {name}. Impressive
    Fresh snow, metaphorically speaking
    The worm never stood a chance, {name}
    Good early morning, {name}
    Did you even hit snooze, {name}?
    The inbox is still asleep, {name}
    A head start, {name}?
    Brave hour, {name}
    Is the coffee doing its job, {name}?
    Sunrise soon, {name}. What's first?
    Before the noise begins, {name}
    The quiet part of the day, {name}
    Yawn, stretch, ship
    Rise, shine, or just rise, {name}?
    Did you sleep well, {name}?
    What did you dream up, {name}?
    The roosters are taking notes, {name}
    Up and at it, {name}
    A whole day, still in the wrapper
    Slippers on, thinking cap on, {name}?
    The toast isn't ready, but you are
    What's the first domino, {name}?
    Early light, clear head
    The street lamps are clocking out, {name}
    Is this willpower or a toddler, {name}?
    Half awake is still half a plan, {name}
    Let's get ahead of it, {name}
    Nobody's looking yet, {name}. Try something odd?
    Morning's opening act, {name}
    The dew's still loading, {name}
    Who let the morning in, {name}?
    First light, first draft
    Gym, run, or this, {name}?
    The good hours, {name}
    You could've slept in, {name}. Yet here you are
    What should be done before breakfast, {name}?
    Six impossible things before breakfast, {name}?
    Today is brand new, {name}. Dents welcome
    Soft launch of the day, {name}
    The horizon's thinking about it, {name}
    Quick win before sunrise, {name}?
    The birds have started their stand-up
    Hello, daybreak person
    Eyes open, tabs open
    Warm mug, cold start, {name}?
    Let's surprise the afternoon version of you, {name}
  `),
  morning: lines(`
    Good morning, {name}
    Morning, {name}. What's the plan?
    What are we building today, {name}?
    Coffee in hand, {name}?
    Where shall we start, {name}?
    Fresh page, {name}
    What's on the list, {name}?
    Big day or small day, {name}?
    Let's make some progress, {name}
    First things first, {name}?
    Top of the morning, {name}
    Ready when you are, {name}
    The day's young, {name}
    What would make today a win, {name}?
    Second cup already, {name}?
    Hard thing first, {name}?
    Warm up with something easy, {name}?
    Did yesterday leave you any homework, {name}?
    Good to see you, {name}
    Pick a thread, {name}, any thread
    What's top of mind, {name}?
    The cursor's been waiting, {name}
    Let's untangle something, {name}
    Stand-up in one sentence, {name}?
    Meeting-free, one can hope, {name}
    Sharp pencils, {name}?
    Morning brain is the good brain, {name}
    What needs a second pair of eyes, {name}?
    Let's turn coffee into something, {name}
    What did you promise someone yesterday, {name}?
    New day, same excellent you, {name}
    Three things today, {name}. What's one?
    Let's get the ball rolling, {name}
    Draft, build, or think out loud, {name}?
    What are you curious about, {name}?
    The to-do list blinked first, {name}
    A good morning for a good question
    Shall we fix the thing, {name}?
    What's the thing behind the thing, {name}?
    Clear skies in the backlog, {name}?
    What's worth doing well today, {name}?
    Let's write the first bad draft, {name}
    Good ideas serve themselves before noon
    Where did we leave the plot, {name}?
    Anything you've been putting off, {name}?
    Start messy, {name}, tidy later
    Give me your trickiest one, {name}
    Bright and mostly early, {name}
    What's the smallest useful step, {name}?
    The morning is yours, {name}. Spend it well
    Hello again, {name}
    Breakfast settled, brain online?
    Let's give the day a shape, {name}
    Today's headline, {name}?
  `),
  midday: lines(`
    Lunch yet, {name}?
    Halfway there, {name}
    Midday, {name}. How's it going?
    Have you eaten, {name}?
    Crumbs on the keyboard, {name}?
    The sun's at full height, {name}. You?
    Working lunch, {name}?
    How's the morning's plan holding up, {name}?
    High noon, {name}. Your move
    Sandwich in one hand, question in the other
    Checkpoint, {name}. What's next?
    A quick one before lunch, {name}?
    A slow one after lunch, {name}?
    Refuel, then rethink, {name}
    What did the morning teach us, {name}?
    Noon already, {name}?
    The day's hinge, {name}
    What's for lunch, and what's for work?
    Leftovers, or something fresh, {name}?
    Let's clear one thing off the plate, {name}
    Time flies, {name}. Shall we catch it?
    Soup of the day, {name}: your next idea
    Stretch your legs, {name}. I'll hold the cursor
    How many tabs are we at, {name}?
    Still on the first cup, {name}?
    Midday slump, or midday jump, {name}?
    The clock's hands are high-fiving, {name}
    Half a day left, {name}. Plenty
    Anything half-finished, {name}?
    Let's finish what the morning started, {name}
    Did the meeting really need to be a meeting?
    What can I take off your hands, {name}?
    Lunch is a fine time to think, {name}
    Dessert first, {name}?
    What's the plan for part two, {name}?
    A short break counts as strategy, {name}
    Good noon, {name}. We should bring that back
    What would you like to have done by three?
    A question between bites, {name}?
    Peak daylight, {name}. Peak something, anyway
    Water, {name}. Then world domination
    Halftime talk, {name}?
    How's the score, {name}?
    The oven timer in your head went off, {name}
    Something on your mind, or just the menu?
    Hungry for answers, {name}?
    Save room for one more idea, {name}
    Fork, knife, keyboard
    Let's reheat that old idea, {name}
    Today, part one, is in the books, {name}
    The desk picnic is open, {name}
    What's cooking, {name}?
    Any plot twists this morning, {name}?
    Middle of the day, middle of the thought?
  `),
  afternoon: lines(`
    Good afternoon, {name}
    How's the afternoon treating you, {name}?
    Afternoon, {name}. Still going strong?
    What's next, {name}?
    Tea, {name}?
    The three o'clock wall, {name}. Over or around?
    Fresh eyes on something old, {name}?
    Let's land this, {name}
    One good push, {name}?
    What's stuck, {name}?
    Second wind, {name}?
    Snack, then success, {name}
    The day's got legs yet, {name}
    How's the list looking, {name}?
    What did you nearly forget, {name}?
    A biscuit would help, {name}. So might I
    Back for more, {name}?
    Let's make the evening easier, {name}
    What would future you thank you for, {name}?
    Plot thickening nicely, {name}?
    Shall we simplify something, {name}?
    The long shadows are coming, {name}. Quick, an idea
    Too late for coffee, {name}? Says who?
    Rubber duck, reporting for duty, {name}
    Explain it to me like it's Friday, {name}
    What's the real question, {name}?
    Let's cross something off, {name}
    Nearly there, {name}, wherever there is
    Is it nap time or crunch time, {name}?
    A good hour for hard thinking, {name}
    What broke, {name}?
    What worked, {name}?
    Round two, {name}?
    Your afternoon plot twist, {name}?
    Shall we argue with a spreadsheet, {name}?
    Any loose ends, {name}?
    The sun's leaning in to read this, {name}
    Something bold before five, {name}?
    Slow and steady, {name}. Or just steady
    What are we shipping, {name}?
    Got a minute, {name}? I've got several
    Keep the momentum, {name}
    Let's tidy the thinking, {name}
    What's the shortest path from here, {name}?
    Nice to see you again, {name}
    Try the weird idea, {name}?
    It's always five o'clock in some time zone
    Which tab has the music, {name}?
    Half past something, {name}. What's up?
    We could always turn it off and on, {name}
    Where's the fun part, {name}? Start there
    Let's get to the good bit, {name}
    Still thinking about that thing, {name}?
    Ask me the thing you'd ask a stranger on a train
  `),
  evening: lines(`
    Good evening, {name}
    How was the day, {name}?
    Winding down, or warming up, {name}?
    Evening, {name}. What's the story?
    Dinner first, {name}?
    The golden hour, {name}
    Side project o'clock, {name}
    What did today leave behind, {name}?
    One for the road, {name}?
    Feet up, {name}, ideas out
    Shall we wrap something up, {name}?
    The good part of the day, {name}
    Off the clock, {name}? Mostly?
    What's for fun tonight, {name}?
    Build something nobody asked for, {name}?
    Candlelight and code review, {name}
    The day's credits are rolling, {name}
    How did it go, {name}?
    Anything to celebrate, {name}?
    Tell me the best bit of today, {name}
    Sunset's doing its thing, {name}. And us?
    Let's leave a note for tomorrow, {name}
    A quiet evening, or a mad scientist one?
    What are you making, {name}?
    The kitchen's closed, the lab is open
    Couch mode, {name}?
    Let's learn something pointless, {name}
    A little tinkering, {name}?
    Second shift, first choice, {name}
    What's worth staying in for, {name}?
    Recipe, rabbit hole, or real work, {name}?
    The commute's over, {name}. Even the short one
    Let's put a bow on it, {name}
    Something you wanted to ask all day, {name}?
    The lamp is on, {name}
    Loosen the collar, {name}. What's up?
    That in-between hour, {name}
    Is this work or play, {name}?
    Best answer before the pasta boils, {name}?
    Dishes can wait, {name}
    Settle in, {name}
    What's the evening's experiment, {name}?
    Let's plan tomorrow so tonight is free, {name}
    How about a small adventure, {name}?
    The day kept some light for you, {name}
    Any unfinished business, {name}?
    Slippers and big ideas, {name}
    What would you build with a free evening?
    Let's make tomorrow jealous, {name}
    Pull up a chair, {name}
    Dusk already, {name}?
    The neighbours are cooking something good, {name}
    You made it to evening, {name}. Nicely done
    Prime time, {name}. You're on
  `),
  night: lines(`
    Good night, or not yet, {name}?
    Burning the late candle, {name}?
    One more idea, {name}?
    Night, {name}. The thinking kind
    Just five more minutes, {name}?
    The day's bonus round, {name}
    What's left in the tank, {name}?
    The stars are clocking in, {name}
    Last orders for ideas, {name}
    Quiet out there, {name}. Loud in here?
    The house is quiet, {name}
    Teeth brushed, tabs open, {name}?
    A bedtime story, or a build log, {name}?
    Lights low, {name}, brain on
    What's the last thing on your mind, {name}?
    Still at it, {name}? Respect
    Let's not start anything big, {name}. Or let's
    Tomorrow's problem, {name}? Or tonight's?
    The moon's up, {name}. So are you
    Finish strong, {name}
    Camomile or caffeine, {name}?
    Let's close a tab together, {name}
    Final boss of the day, {name}?
    How did it get this late, {name}?
    A late note to self, {name}?
    The streetlights are listening, {name}
    Too wired to wind down, {name}?
    Let's get it out of your head, {name}
    Write it down, {name}, then sleep on it
    The night's young, {name}. Ish
    A calm hour, {name}
    Where the best rabbit holes begin, {name}
    What kept nagging you today, {name}?
    End on a good one, {name}
    Blankets, laptop, one question
    The crickets approve, {name}
    Off to bed soon, {name}? Sure you are
    Moon's out, notes out
    Shall we make tomorrow easier, {name}?
    One small fix before lights out, {name}?
    Late edition, {name}. What's the lead?
    It's giving encore, {name}
    Anything to get off your chest, {name}?
    The day is almost merged, {name}
    Let's tuck this one in, {name}
    Whose idea was one more episode, {name}?
    Night mode, day dreams
    Good things come to those who stay up, {name}
    The dark theme finally makes sense, {name}
    Go on then, {name}, impress the moon
    A nightcap for the mind, {name}?
    What would you tell this morning's you, {name}?
    We close when you do, {name}
    Almost tomorrow, {name}. Any last requests?
  `),
};

export const BY_DAY: Record<number, string[]> = {
  0: lines(`
    Sunday, {name}. Slowly does it
    A lazy Sunday question, {name}?
    Sunday rules, {name}: no rules
    Plotting the week ahead, {name}?
  `),
  1: lines(`
    Monday, {name}. We meet again
    Be gentle with Monday, {name}
    New week, {name}. Same sparkle
    Monday has entered the chat, {name}
  `),
  2: lines(`
    Tuesday, the underrated one, {name}
    It's only Tuesday, {name}? Really?
    Tuesday, {name}. Full steam, half fuss
    Tacos, then tasks, {name}?
  `),
  3: lines(`
    Midweek, {name}. The view's nice from here
    Wednesday, {name}. Downhill from now
    Over the hump, {name}?
    Wednesday's child is full of tabs, {name}
  `),
  4: lines(`
    Thursday, {name}. Friday's understudy
    So close to Friday, {name}
    Thursday thoughts, {name}?
    Almost the good end of the week, {name}
  `),
  5: lines(`
    It's Friday, {name}. Need I say more?
    Friday, {name}. Deploy at your own risk
    Last lap of the week, {name}
    What are we leaving for Monday, {name}?
  `),
  6: lines(`
    Saturday, {name}. This one's for you
    Weekend project, {name}?
    Saturday, {name}. No meetings, just ideas
    Hobby hours, {name}
  `),
};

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
    Cold outside, warm keyboard
    Snowball's chance, {name}? I like those odds
  `),
  rain: lines(`
    Rainy day, {name}. Good for thinking
    Mind the puddle, {name}
    Forgot your umbrella, {name}? Use the pointer
    Pitter patter, big ideas
    Perfect weather for staying in, {name}
    Listen to that, {name}. Lovely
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
    Knock knock, says the roof
    That's not me typing, {name}, that's the hail
    Free marbles, {name}. Help yourself
    Somebody up there is spilling the ice
    Hail, {name}. What are we after?
    Good thing the message box is sturdy, {name}
    Tap, tap, tap. Your turn, {name}
    A small ice age, {name}. What's the plan?
  `),
  thunder: lines(`
    Storm's a long way off, {name}. We're fine in here
    Big sky tonight, {name}
    Count the seconds, {name}. Then ask
    A rumble of an idea, {name}?
    Brainstorm weather, {name}
    Clouds up there, clear heads down here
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
    The plot thickens, and so does the fog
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
    Crunchy out there, {name}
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
    Pink outside, blank page inside
    Winter's over, {name}. Windows open
    The trees dressed up for you, {name}
    Soft landing, {name}. What's first?
    Blossom's out, {name}. Shall we be too?
    A gentle one today, {name}?
    Blooming marvellous to see you, {name}
  `),
  fireflies: lines(`
    Hold still, {name}, they're curious
    A bright idea, {name}?
    The night has its lights on, {name}
    Little lights, big question?
    They like you, {name}
    Warm night, {name}. What's glowing?
    Don't mind the audience, {name}
    Follow the small lights, {name}
    Tiny lanterns, no hurry
    Even the bugs are bright here, {name}
    Lights are on, {name}, and somebody's home
    One spark is plenty, {name}
  `),
};
