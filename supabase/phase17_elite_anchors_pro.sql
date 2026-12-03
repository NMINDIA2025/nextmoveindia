-- =====================================================================
-- Phase 17: new course "Elite Anchors Club Pro" (ages 15 to 17)
--   - course, 10 day-wise lessons (learn + class activity), video challenges
--   - Demo kit (staff only). Safe to run more than once.
--   - Lessons open inside the LMS (no outside link needed).
-- =====================================================================
insert into public.courses (slug, name, description, age_min, age_max, active)
values ('elite-anchors-club-pro', 'Elite Anchors Club Pro',
 'Professional anchoring, public speaking, interviews and leadership for learners aged 15 to 17.', 15, 17, true)
on conflict (slug) do update set name = excluded.name, description = excluded.description,
  age_min = excluded.age_min, age_max = excluded.age_max, active = true;

insert into public.course_days (course_name, day_no, emoji, title, goal) values
($q$Elite Anchors Club Pro$q$,1,$q$🎤$q$,$q$Presence & First Impressions$q$,$q$Walk in, introduce yourself and hold the room with confidence.$q$),
($q$Elite Anchors Club Pro$q$,2,$q$🔊$q$,$q$Voice Mastery: Pace, Pitch & Pause$q$,$q$Control your voice so every word lands clearly.$q$),
($q$Elite Anchors Club Pro$q$,3,$q$📖$q$,$q$Storytelling for Anchors$q$,$q$Hold attention with a short story that has a beginning, a turn and an ending.$q$),
($q$Elite Anchors Club Pro$q$,4,$q$⚡$q$,$q$Impromptu Speaking with PREP$q$,$q$Speak clearly on any topic with no preparation.$q$),
($q$Elite Anchors Club Pro$q$,5,$q$🎙️$q$,$q$Interview Skills: Ask Better Questions$q$,$q$Interview a guest with open questions and active listening.$q$),
($q$Elite Anchors Club Pro$q$,6,$q$🎪$q$,$q$Event Anchoring: Script & Run of Show$q$,$q$Plan and open an event like a professional host.$q$),
($q$Elite Anchors Club Pro$q$,7,$q$⚖️$q$,$q$Debate Foundations: Claim, Evidence, Reasoning$q$,$q$Argue a position with logic, not volume.$q$),
($q$Elite Anchors Club Pro$q$,8,$q$📰$q$,$q$News Anchoring$q$,$q$Read and present news with clarity and authority.$q$),
($q$Elite Anchors Club Pro$q$,9,$q$🧘$q$,$q$Handling Nerves & Recovering from Mistakes$q$,$q$Turn nervous energy into stage energy.$q$),
($q$Elite Anchors Club Pro$q$,10,$q$🏆$q$,$q$Showcase: Host a Mini Event$q$,$q$Put everything together and host a 5-minute event.$q$)
on conflict (course_name, day_no) do update set emoji=excluded.emoji, title=excluded.title, goal=excluded.goal;

insert into public.materials (title, course_name, purpose, day_no, section, kind, age_group, language, description, published, sort_order)
select v.title, v.course, v.purpose, v.day, v.sec, v.kind, '15-17', 'English', v.descr, true, v.ord
from (values
($q$Demo class run sheet (30 minutes)$q$,$q$Elite Anchors Club Pro$q$,'demo',null::int,'learn',$q$worksheet$q$,$q$## Before the demo
- Test the Meet link, camera and sound 10 minutes early.
- Open the Pro demo activity and keep it ready to share.
- Check the learner's name and age on the lead.
## Run sheet
- 0 to 3 min: Warm welcome. Ask the learner one question about their hobbies.
- 3 to 8 min: Quick voice and confidence check (read a 3-line script).
- 8 to 20 min: Demo activity: 60-second professional introduction.
- 20 to 25 min: Specific, honest feedback with 2 strengths and 1 stretch goal.
- 25 to 30 min: Show the Elite Anchors Club Pro journey and invite the parent to ask questions.
## Tone
Treat the learner as a young professional. Avoid childish praise; be specific and respectful.$q$,1),
($q$Demo activity: Introduce yourself like a pro$q$,$q$Elite Anchors Club Pro$q$,'demo',null::int,'learn',$q$worksheet$q$,$q$## Goal
Show the learner how much they can improve in 15 minutes.
## Steps
- Teach the formula: Greeting + Name + One interesting fact + Welcome line.
- Learner prepares for 2 minutes, then performs a first take.
- Give two tips on posture and pace, then ask for a second take.
- Play both takes side by side if possible, so the learner and parent see the improvement.
## Feedback script
"Take one was good. Take two shows a clear jump in confidence. Here is what we will build on over the course."$q$,2),
($q$Parent talking points: Elite Anchors Club Pro$q$,$q$Elite Anchors Club Pro$q$,'demo',null::int,'learn',$q$worksheet$q$,$q$## Who it is for
Teenagers aged 15 to 17 who want to speak, host and lead with confidence for school, college interviews and events.
## What they will gain
- Professional presence and voice control
- Storytelling, impromptu speaking and interview skills
- Event and news anchoring, debate and leadership
- A video portfolio they can use for scholarships, school roles and applications
## How it works
- Live classes with a trained mentor and a day-by-day plan
- A recorded video challenge after every class
- Personal feedback and star ratings from the teacher
## Questions to ask the parent
- What does your child want to improve most: confidence, clarity or leadership?
- Does your child have any upcoming school events or interviews?$q$,3),
($q$Day 1 · Presence & First Impressions$q$,$q$Elite Anchors Club Pro$q$,'course',1,'learn','worksheet',$q$## Today's goal
Learn what makes an anchor look and sound professional in the first 10 seconds.
## Learn
- The 3 signals people read first: posture, eye contact, voice.
- Stand tall, feet shoulder-width apart, hands relaxed at the sides or in a calm gesture.
- Look at the camera or audience for a full thought, not in quick glances.
- Open with energy: smile, pause, then speak.
## Anchor's formula
Greeting + Name + One interesting fact + Welcome line.
## Example
"Good evening everyone, I'm Aarav, and I once presented a science show to 300 people. Tonight, it's my honour to host you."$q$,1),
($q$Day 1 · Class activity$q$,$q$Elite Anchors Club Pro$q$,'course',1,'activity','worksheet',$q$## Activity (15 min)
- Record yourself saying a 20-second introduction three times.
- Watch each take on mute and score posture and eye contact from 1 to 5.
- Watch with sound and score voice energy from 1 to 5.
- Pick your best take and note one thing to improve.
## Teacher check
Can the learner hold eye contact for a full sentence? Is the opening line confident?$q$,2),
($q$Day 2 · Voice Mastery: Pace, Pitch & Pause$q$,$q$Elite Anchors Club Pro$q$,'course',2,'learn','worksheet',$q$## Today's goal
Use pace, pitch and pauses on purpose.
## Learn
- Pace: speak at about 130 to 150 words per minute for an event, slower for key points.
- Pitch: lift your voice on questions and good news, lower it for serious lines.
- Pause: a 1-second pause before an important word makes the audience lean in.
- Breathe from the belly, not the chest.
## Warm-up
Hum for 10 seconds, then say: "Red lorry, yellow lorry" five times, getting faster without losing clarity.$q$,1),
($q$Day 2 · Class activity$q$,$q$Elite Anchors Club Pro$q$,'course',2,'activity','worksheet',$q$## Activity (15 min)
- Read the same 4-line announcement three ways: too fast, too slow, then just right.
- Mark the words you will stress with a highlighter and mark pauses with a slash.
- Read it to a partner and ask which version they trusted most.
## Teacher check
Did the learner use at least two deliberate pauses?$q$,2),
($q$Day 3 · Storytelling for Anchors$q$,$q$Elite Anchors Club Pro$q$,'course',3,'learn','worksheet',$q$## Today's goal
Tell a 60-second story that connects with any audience.
## Learn
- Every strong story has: Hook, Problem, Turning point, Lesson.
- Start in the middle of the action, not with background.
- Use one vivid detail (a sound, a smell, a colour) to make it real.
- End by linking the story to the audience.
## Example hook
"The microphone died ten seconds before I walked on stage."$q$,1),
($q$Day 3 · Class activity$q$,$q$Elite Anchors Club Pro$q$,'course',3,'activity','worksheet',$q$## Activity (20 min)
- Choose a real moment from your life when you learned something.
- Plan it on four lines: Hook, Problem, Turning point, Lesson.
- Tell it aloud in 60 seconds while a partner times you.
- Partner gives one 'wow' and one 'wish'.
## Teacher check
Is there a clear hook and a lesson in under 70 seconds?$q$,2),
($q$Day 4 · Impromptu Speaking with PREP$q$,$q$Elite Anchors Club Pro$q$,'course',4,'learn','worksheet',$q$## Today's goal
Answer any question in 45 seconds with a clear structure.
## Learn the PREP method
- Point: say your answer in one sentence.
- Reason: give the main reason.
- Example: share a short real example.
- Point again: repeat the answer to close.
## Rule
It is fine to take 3 seconds to think. Silence looks confident; filler words do not.$q$,1),
($q$Day 4 · Class activity$q$,$q$Elite Anchors Club Pro$q$,'course',4,'activity','worksheet',$q$## Activity: Topic Cards (20 min)
- Teacher gives a random topic, for example: 'Should school start later?', 'Is social media good for teenagers?', 'My dream city'.
- Learner has 20 seconds to think and 45 seconds to speak using PREP.
- Repeat three times with new topics.
## Teacher check
Count filler words (um, like, you know). Aim for fewer than 3 per answer.$q$,2),
($q$Day 5 · Interview Skills: Ask Better Questions$q$,$q$Elite Anchors Club Pro$q$,'course',5,'learn','worksheet',$q$## Today's goal
Host a short interview that makes the guest shine.
## Learn
- Open questions start with What, How or Why. They get stories, not yes or no.
- Use follow-ups: "Tell me more about that", "What happened next?"
- Listen to the answer; your next question comes from what they just said.
- Thank the guest and summarise in one line.
## Question ladder
Warm-up, Journey, Challenge, Advice.$q$,1),
($q$Day 5 · Class activity$q$,$q$Elite Anchors Club Pro$q$,'course',5,'activity','worksheet',$q$## Activity: Mock Interview (20 min)
- Work in pairs: one is the Anchor, one is a guest (a student, an inventor or an athlete).
- Anchor prepares 5 questions using the ladder, then conducts a 3-minute interview.
- Swap roles.
## Teacher check
Did the anchor ask at least one follow-up that was not on the paper?$q$,2),
($q$Day 6 · Event Anchoring: Script & Run of Show$q$,$q$Elite Anchors Club Pro$q$,'course',6,'learn','worksheet',$q$## Today's goal
Build a run-of-show and write confident transitions.
## Learn
- Run-of-show = the order of the event with timings.
- Anchor's three jobs: open, connect, close.
- Transition formula: Thank the last act + one-line bridge + introduce the next.
- Always know how to recover if something goes wrong: smile, breathe, move on.
## Example
"What a powerful performance! Give them a big round of applause. Now, from music to magic: please welcome..."$q$,1),
($q$Day 6 · Class activity$q$,$q$Elite Anchors Club Pro$q$,'course',6,'activity','worksheet',$q$## Activity (25 min)
- Plan a 20-minute school event with 5 acts.
- Write the opening (30 seconds), four transitions and a closing thank-you.
- Perform the opening and two transitions standing up.
## Teacher check
Are the transitions smooth and under 15 seconds each?$q$,2),
($q$Day 7 · Debate Foundations: Claim, Evidence, Reasoning$q$,$q$Elite Anchors Club Pro$q$,'course',7,'learn','worksheet',$q$## Today's goal
Build a clear argument and respond politely to the other side.
## Learn
- Claim: your position in one sentence.
- Evidence: a fact, a number or an example.
- Reasoning: explain why the evidence supports the claim.
- Rebuttal: acknowledge, then challenge ("I understand that..., however...").
- Tone: firm, respectful, never personal.$q$,1),
($q$Day 7 · Class activity$q$,$q$Elite Anchors Club Pro$q$,'course',7,'activity','worksheet',$q$## Activity: 2-minute Mini Debate (25 min)
- Motion: 'Homework should be optional.'
- Side A speaks for 1 minute, Side B for 1 minute, then each gets 30 seconds to rebut.
- Swap sides and repeat, so everyone argues both views.
## Teacher check
Did each speaker use Claim, Evidence and Reasoning, and a polite rebuttal?$q$,2),
($q$Day 8 · News Anchoring$q$,$q$Elite Anchors Club Pro$q$,'course',8,'learn','worksheet',$q$## Today's goal
Present a 60-second news bulletin like a professional anchor.
## Learn
- Inverted pyramid: the most important fact comes first.
- Use short sentences and numbers sparingly.
- Neutral tone: report, do not opinionate.
- Practise pronouncing names and places before you go live.
- Eyes up: look at the camera between sentences.
## Structure
Headline, Key facts, Quote or detail, Sign-off.$q$,1),
($q$Day 8 · Class activity$q$,$q$Elite Anchors Club Pro$q$,'course',8,'activity','worksheet',$q$## Activity (25 min)
- Choose one age-appropriate news story from a trusted source.
- Rewrite it into a 60-second bulletin with a headline and sign-off.
- Present to the camera. Teacher or partner scores clarity, pace and eye contact.
## Teacher check
Is the first sentence the most important fact?$q$,2),
($q$Day 9 · Handling Nerves & Recovering from Mistakes$q$,$q$Elite Anchors Club Pro$q$,'course',9,'learn','worksheet',$q$## Today's goal
Stay calm and recover smoothly when things go wrong.
## Learn
- Nerves are energy. Name it: "I'm excited" instead of "I'm scared".
- 4-4-4 breathing: in for 4, hold for 4, out for 4, repeat 3 times.
- If you forget a line: pause, breathe, repeat your last sentence, continue.
- If you make a mistake: correct it lightly and keep going. The audience follows your reaction.
- Prepare the first 30 seconds word for word.$q$,1),
($q$Day 9 · Class activity$q$,$q$Elite Anchors Club Pro$q$,'course',9,'activity','worksheet',$q$## Activity: Crash Test (20 min)
- Learner speaks for 1 minute on a topic while the teacher creates small interruptions (a phone buzz, a cough, a missed cue).
- Learner practises the recovery moves without losing flow.
- Reflect: what worked and what felt hardest?
## Teacher check
Did the learner recover within 3 seconds each time?$q$,2),
($q$Day 10 · Showcase: Host a Mini Event$q$,$q$Elite Anchors Club Pro$q$,'course',10,'learn','worksheet',$q$## Today's goal
Host a complete mini event using every skill from Days 1 to 9.
## Checklist
- Strong opening with name and welcome (Day 1)
- Clear voice with pauses (Day 2)
- A short story or hook (Day 3)
- A question to the audience or guest (Day 4 and 5)
- Smooth transitions and a closing thank-you (Day 6)
- Calm recovery if something goes wrong (Day 9)
## Scoring
Presence, Voice, Content, Structure, Connection. Each out of 5.$q$,1),
($q$Day 10 · Class activity$q$,$q$Elite Anchors Club Pro$q$,'course',10,'activity','worksheet',$q$## Activity: Final Showcase (30 min)
- Each learner hosts a 5-minute mini event for classmates and parents: opening, two introductions, one audience question and a closing.
- Teacher and peers score using the five criteria.
- Celebrate with a certificate moment.
## Teacher check
Does the learner have at least 20 out of 25 points?$q$,2)
) as v(title, course, purpose, day, sec, kind, descr, ord)
where not exists (select 1 from public.materials m where m.title = v.title and m.course_name = v.course);

insert into public.assignments (title, instructions, course_name, day_no, answer_type, published)
select v.title, v.instr, v.course, v.day, 'video', true
from (values
($q$Day 1 video challenge: Presence & First Impressions$q$,$q$Record a 30-second professional introduction: greeting, name, one interesting fact and a welcome line. Look into the camera and keep your posture tall.$q$,$q$Elite Anchors Club Pro$q$,1),
($q$Day 2 video challenge: Voice Mastery: Pace, Pitch & Pause$q$,$q$Read a 6-line event announcement of your choice. Mark your pauses and stressed words first, then record it in one take with clear pace and at least two deliberate pauses.$q$,$q$Elite Anchors Club Pro$q$,2),
($q$Day 3 video challenge: Storytelling for Anchors$q$,$q$Record a 60-second personal story with a hook, a problem, a turning point and a lesson. Use one vivid detail.$q$,$q$Elite Anchors Club Pro$q$,3),
($q$Day 4 video challenge: Impromptu Speaking with PREP$q$,$q$Pick any topic card from the class and answer it in 45 seconds using PREP. Record one take. No notes.$q$,$q$Elite Anchors Club Pro$q$,4),
($q$Day 5 video challenge: Interview Skills: Ask Better Questions$q$,$q$Interview a family member or friend for 2 minutes with at least 4 open questions and one follow-up. Send the video or a screen recording.$q$,$q$Elite Anchors Club Pro$q$,5),
($q$Day 6 video challenge: Event Anchoring: Script & Run of Show$q$,$q$Write and record the opening and two transitions for a school annual day event. Stand up, use a mic or phone, and keep each transition under 15 seconds.$q$,$q$Elite Anchors Club Pro$q$,6),
($q$Day 7 video challenge: Debate Foundations: Claim, Evidence, Reasoning$q$,$q$Choose one motion from today's class and record a 90-second speech: claim, one piece of evidence, your reasoning and a one-line rebuttal.$q$,$q$Elite Anchors Club Pro$q$,7),
($q$Day 8 video challenge: News Anchoring$q$,$q$Record a 60-second news bulletin on a story you choose. Start with the headline and finish with a sign-off line such as "Reporting for Next Move, I'm ...".$q$,$q$Elite Anchors Club Pro$q$,8),
($q$Day 9 video challenge: Handling Nerves & Recovering from Mistakes$q$,$q$Record a 60-second talk on your favourite topic. Include one planned slip (a small mistake) and show how you recover smoothly. Add one sentence on how you calmed yourself.$q$,$q$Elite Anchors Club Pro$q$,9),
($q$Day 10 video challenge: Showcase: Host a Mini Event$q$,$q$Record your final 3 to 5 minute mini event hosting video: opening, two introductions, an audience question and a closing thank-you. This is your showcase piece!$q$,$q$Elite Anchors Club Pro$q$,10)
) as v(title, instr, course, day)
where not exists (select 1 from public.assignments a where a.title = v.title and a.course_name = v.course);

select 'course' k,(select count(*) from public.courses where name='Elite Anchors Club Pro')::text v
union all select 'days',(select count(*) from public.course_days where course_name='Elite Anchors Club Pro')::text
union all select 'materials',(select count(*) from public.materials where course_name='Elite Anchors Club Pro')::text
union all select 'challenges',(select count(*) from public.assignments where course_name='Elite Anchors Club Pro')::text;
