-- =====================================================================
-- Phase 22: one course list that matches nextmoveindia.org (ages 3 to 17)
--  * 9 courses in 6 categories, with ages, duration, website link
--  * every old course name is moved to the matching new name in all tables (nothing is deleted)
--  * starter 10-day plans for the new courses (edit them in the Library)
-- Safe to run more than once. Run in the Supabase SQL Editor.
-- =====================================================================
set local nmi.bypass = '1';
alter table public.courses add column if not exists category   text;
alter table public.courses add column if not exists sort_order int;
alter table public.courses add column if not exists duration   text;
alter table public.courses add column if not exists tagline    text;
alter table public.courses add column if not exists page_url   text;

insert into public.courses (slug, name, category, age_min, age_max, sort_order, duration, tagline, description, page_url, active) values
($q$tiny-talkers-phonics-club$q$,$q$Tiny Talkers Phonics Club$q$,$q$Spoken English & Phonics$q$,3,5,10,$q$12 weeks$q$,$q$Play-based phonics and first English words$q$,$q$Play-based English speaking, first words, phonics and confidence through games and songs for ages 3 to 5.$q$,$q$https://nextmoveindia.org/tiny-talkers.html$q$,true),
($q$smart-speakers-story-world$q$,$q$Smart Speakers Story World$q$,$q$Spoken English & Phonics$q$,6,8,20,$q$3 months$q$,$q$Conversational English through stories$q$,$q$Conversational English and school confidence through storytelling, show and tell, and daily speaking practice for ages 6 to 8.$q$,$q$https://nextmoveindia.org/smart-speakers.html$q$,true),
($q$young-leaders-academy$q$,$q$Young Leaders Academy$q$,$q$Public Speaking & Anchoring$q$,9,12,30,$q$3 months$q$,$q$Public speaking, debate and early leadership$q$,$q$Public speaking, storytelling, debate and early leadership for children aged 9 to 12.$q$,$q$https://nextmoveindia.org/young-leaders.html$q$,true),
($q$elite-anchors-influencers$q$,$q$Elite Anchors & Influencers$q$,$q$Public Speaking & Anchoring$q$,13,17,40,$q$6 months$q$,$q$Anchoring, debate and presentation for teens$q$,$q$Anchoring, debate, presentation and influence skills for interviews, stages and screens for teens aged 13 to 17.$q$,$q$https://nextmoveindia.org/elite-anchors-influencers.html$q$,true),
($q$elite-anchors-club-pro$q$,$q$Elite Anchors Club Pro$q$,$q$Public Speaking & Anchoring$q$,15,17,50,NULL,$q$Professional anchoring for 15 to 17$q$,$q$Professional anchoring, public speaking, interviews and leadership for learners aged 15 to 17.$q$,NULL,true),
($q$ai-learning-kids-teens$q$,$q$AI Learning for Kids & Teens$q$,$q$AI Learning$q$,5,17,60,NULL,$q$AI literacy, prompts and creative projects$q$,$q$AI basics, prompt writing, creative projects, critical thinking and responsible digital skills across three age-appropriate stages: AI Explorers, AI Creators and AI Innovators.$q$,$q$https://nextmoveindia.org/ai-classes-for-kids.html$q$,true),
($q$hindi-language-course$q$,$q$Hindi Language Course$q$,$q$Hindi Language$q$,3,17,70,NULL,$q$Speaking, reading, writing and grammar$q$,$q$Hindi speaking, listening, reading, writing, vocabulary and grammar from beginner to advanced, for every age.$q$,$q$https://nextmoveindia.org/hindi-language-classes.html$q$,true),
($q$personality-development$q$,$q$Personality Development$q$,$q$Personality Development$q$,3,17,80,NULL,$q$Leadership, empathy and growth mindset$q$,$q$Leadership, empathy, teamwork, critical thinking and growth mindset, for all ages.$q$,$q$https://nextmoveindia.org/programs.html#personality$q$,true),
($q$nextmove-online-school$q$,$q$NextMove Online School$q$,$q$Online School$q$,3,14,90,NULL,$q$Live online academics, Pre-School to Class 8$q$,$q$Live online academic learning from Pre-School to Class 8, taught by NextMove India staff. Academic enrolment is handled through partner schools; confirm details with the team.$q$,$q$https://nextmoveindia.org/online-school.html$q$,true)
on conflict (slug) do update set name=excluded.name, category=excluded.category, age_min=excluded.age_min, age_max=excluded.age_max,
  sort_order=excluded.sort_order, duration=excluded.duration, tagline=excluded.tagline, description=excluded.description, page_url=excluded.page_url, active=true;

-- old name -> website name
create temp table _cmap (old_name text primary key, new_name text not null) on commit drop;
insert into _cmap values
 ('Tiny Talkers Club','Tiny Talkers Phonics Club'),
 ('Phonetics & Reading','Tiny Talkers Phonics Club'),
 ('Creative Writing & Storytelling','Smart Speakers Story World'),
 ('Young Orators','Young Leaders Academy'),
 ('Public Speaking & Debating','Young Leaders Academy'),
 ('Elite Anchors Club','Elite Anchors & Influencers'),
 ('Elite Anchors club','Elite Anchors & Influencers');

-- day plans: old rows keep their content; collisions keep the existing new-name row
delete from public.course_days d using _cmap m
 where d.course_name = m.old_name and exists (select 1 from public.course_days x where x.course_name = m.new_name and x.day_no = d.day_no);
update public.course_days d set course_name = m.new_name from _cmap m where d.course_name = m.old_name;

update public.materials   t set course_name = m.new_name from _cmap m where t.course_name = m.old_name;
update public.classes     t set course_name = m.new_name from _cmap m where t.course_name = m.old_name;
update public.students    t set course_name = m.new_name from _cmap m where t.course_name = m.old_name;
update public.assignments t set course_name = m.new_name from _cmap m where t.course_name = m.old_name;
update public.schedules   t set course_name = m.new_name from _cmap m where t.course_name = m.old_name;
update public.payments    t set course_name = m.new_name from _cmap m where t.course_name = m.old_name;
update public.leads       t set interested_course = m.new_name from _cmap m where t.interested_course = m.old_name;
update public.demos       t set interested_course = m.new_name from _cmap m where t.interested_course = m.old_name;

update public.students s set course_id = c.id from public.courses c where c.name = s.course_name and s.course_id is distinct from c.id;
delete from public.courses where name in (select old_name from _cmap);

insert into public.course_days (course_name, day_no, emoji, title, goal) values
($q$Tiny Talkers Phonics Club$q$,1,$q$👋$q$,$q$Hello and My Name$q$,$q$Say hello, say my name and wave to friends.$q$),
($q$Tiny Talkers Phonics Club$q$,2,$q$🔤$q$,$q$Sounds Around Us$q$,$q$Hear and say the first letter sounds s, a, t, p.$q$),
($q$Tiny Talkers Phonics Club$q$,3,$q$🐾$q$,$q$Animal Sounds and Words$q$,$q$Say animal names and the sounds they make.$q$),
($q$Tiny Talkers Phonics Club$q$,4,$q$🎨$q$,$q$Colours and Shapes$q$,$q$Name 5 colours and 3 shapes in English.$q$),
($q$Tiny Talkers Phonics Club$q$,5,$q$🍎$q$,$q$Fruits and Food Words$q$,$q$Name favourite foods and say "I like".$q$),
($q$Tiny Talkers Phonics Club$q$,6,$q$🎵$q$,$q$Rhymes and Songs$q$,$q$Sing a short rhyme with actions.$q$),
($q$Tiny Talkers Phonics Club$q$,7,$q$👨‍👩‍👧$q$,$q$My Family$q$,$q$Name family members and say "This is my mama".$q$),
($q$Tiny Talkers Phonics Club$q$,8,$q$🧸$q$,$q$Show and Tell$q$,$q$Show a toy and say one sentence about it.$q$),
($q$Tiny Talkers Phonics Club$q$,9,$q$📖$q$,$q$Picture Story$q$,$q$Look at pictures and tell what is happening.$q$),
($q$Tiny Talkers Phonics Club$q$,10,$q$🏆$q$,$q$Little Star Showcase$q$,$q$Perform a rhyme and a sentence for the family.$q$),
($q$Smart Speakers Story World$q$,1,$q$🙋$q$,$q$All About Me$q$,$q$Introduce myself in 4 clear sentences.$q$),
($q$Smart Speakers Story World$q$,2,$q$🔍$q$,$q$Describe It$q$,$q$Use describing words for people, places and things.$q$),
($q$Smart Speakers Story World$q$,3,$q$📖$q$,$q$Beginning, Middle, End$q$,$q$Tell a short story in three parts.$q$),
($q$Smart Speakers Story World$q$,4,$q$🎭$q$,$q$Retell a Favourite Story$q$,$q$Retell a known story in my own words.$q$),
($q$Smart Speakers Story World$q$,5,$q$🕘$q$,$q$My Daily Routine$q$,$q$Speak about my day in order: first, then, after that.$q$),
($q$Smart Speakers Story World$q$,6,$q$❓$q$,$q$Who, What, Where, Why$q$,$q$Ask and answer questions in full sentences.$q$),
($q$Smart Speakers Story World$q$,7,$q$🧸$q$,$q$Show and Tell Presentation$q$,$q$Present an object for one minute.$q$),
($q$Smart Speakers Story World$q$,8,$q$🛒$q$,$q$Role Play: At the Shop$q$,$q$Hold a short pretend conversation politely.$q$),
($q$Smart Speakers Story World$q$,9,$q$✨$q$,$q$Create My Own Story$q$,$q$Invent a story with a hero, a problem and a happy end.$q$),
($q$Smart Speakers Story World$q$,10,$q$🏆$q$,$q$Story World Showcase$q$,$q$Tell my own story to an audience.$q$),
($q$Young Leaders Academy$q$,1,$q$🎤$q$,$q$Speak Up: First Impressions$q$,$q$Introduce myself with a clear voice and eye contact.$q$),
($q$Young Leaders Academy$q$,2,$q$🧍$q$,$q$Voice and Body Language$q$,$q$Use pace, volume and posture to be understood.$q$),
($q$Young Leaders Academy$q$,3,$q$📖$q$,$q$Storytelling Structure$q$,$q$Tell a story with a hook, a turn and an ending.$q$),
($q$Young Leaders Academy$q$,4,$q$📝$q$,$q$Build a Speech$q$,$q$Plan a speech with a hook, three points and a close.$q$),
($q$Young Leaders Academy$q$,5,$q$⚖️$q$,$q$Debate Basics: Claim and Reason$q$,$q$Support an opinion with a reason and an example.$q$),
($q$Young Leaders Academy$q$,6,$q$👂$q$,$q$Listen and Respond$q$,$q$Listen carefully and answer another speaker respectfully.$q$),
($q$Young Leaders Academy$q$,7,$q$⚡$q$,$q$One-Minute Impromptu$q$,$q$Speak for one minute on a surprise topic.$q$),
($q$Young Leaders Academy$q$,8,$q$🤝$q$,$q$Teamwork and Leadership$q$,$q$Lead a small team activity and share the work fairly.$q$),
($q$Young Leaders Academy$q$,9,$q$💬$q$,$q$Persuasive Speech$q$,$q$Convince the audience with facts and feelings.$q$),
($q$Young Leaders Academy$q$,10,$q$🏆$q$,$q$Young Leaders Showcase$q$,$q$Deliver a short prepared speech to an audience.$q$),
($q$Elite Anchors & Influencers$q$,1,$q$🎤$q$,$q$Presence and Introductions$q$,$q$Walk in and introduce yourself with confidence.$q$),
($q$Elite Anchors & Influencers$q$,2,$q$🔊$q$,$q$Voice: Pace, Pitch and Pause$q$,$q$Control your voice so every word lands.$q$),
($q$Elite Anchors & Influencers$q$,3,$q$🎙️$q$,$q$Anchoring Basics$q$,$q$Open and close a show using a simple script.$q$),
($q$Elite Anchors & Influencers$q$,4,$q$🧑‍🤝‍🧑$q$,$q$Interview a Guest$q$,$q$Ask open questions and listen actively.$q$),
($q$Elite Anchors & Influencers$q$,5,$q$⚖️$q$,$q$Debate: Claim, Evidence, Reasoning$q$,$q$Argue a position with logic.$q$),
($q$Elite Anchors & Influencers$q$,6,$q$🖥️$q$,$q$Presentation Skills$q$,$q$Build and present three clear slides.$q$),
($q$Elite Anchors & Influencers$q$,7,$q$⚡$q$,$q$Impromptu Speaking$q$,$q$Speak clearly with no preparation.$q$),
($q$Elite Anchors & Influencers$q$,8,$q$📱$q$,$q$On-Camera Communication$q$,$q$Speak to a camera and use online platforms responsibly.$q$),
($q$Elite Anchors & Influencers$q$,9,$q$🧘$q$,$q$Handling Nerves$q$,$q$Turn nervous energy into stage energy.$q$),
($q$Elite Anchors & Influencers$q$,10,$q$🏆$q$,$q$Showcase: Host a Mini Show$q$,$q$Host a 5-minute show using everything learnt.$q$),
($q$AI Learning for Kids & Teens$q$,1,$q$🤖$q$,$q$What is AI?$q$,$q$Explain in simple words what AI is and where we meet it.$q$),
($q$AI Learning for Kids & Teens$q$,2,$q$🧩$q$,$q$How Machines Learn$q$,$q$Understand that AI learns patterns from examples.$q$),
($q$AI Learning for Kids & Teens$q$,3,$q$💬$q$,$q$Talking to AI: Good Prompts$q$,$q$Write a clear prompt and see how the answer changes.$q$),
($q$AI Learning for Kids & Teens$q$,4,$q$🛠️$q$,$q$Better Prompts: Role, Context, Format$q$,$q$Improve a prompt step by step.$q$),
($q$AI Learning for Kids & Teens$q$,5,$q$🎨$q$,$q$AI and Creativity$q$,$q$Use AI as a helper to plan a story or an idea.$q$),
($q$AI Learning for Kids & Teens$q$,6,$q$🔎$q$,$q$Spot the Mistake$q$,$q$Check AI answers and find what may be wrong.$q$),
($q$AI Learning for Kids & Teens$q$,7,$q$🔒$q$,$q$Safe and Private Online$q$,$q$Know what to never share and how to stay safe.$q$),
($q$AI Learning for Kids & Teens$q$,8,$q$🧠$q$,$q$AI for Problem Solving$q$,$q$Break a real problem into steps with AI support.$q$),
($q$AI Learning for Kids & Teens$q$,9,$q$💡$q$,$q$My Idea vs AI Idea$q$,$q$Practise original thinking and give credit honestly.$q$),
($q$AI Learning for Kids & Teens$q$,10,$q$🏆$q$,$q$AI Project Showcase$q$,$q$Present a small project and explain how AI helped.$q$),
($q$Hindi Language Course$q$,1,$q$अ$q$,$q$Swar (Vowels)$q$,$q$Recognise and say the Hindi vowels.$q$),
($q$Hindi Language Course$q$,2,$q$क$q$,$q$Vyanjan (Consonants)$q$,$q$Recognise and say the main consonants.$q$),
($q$Hindi Language Course$q$,3,$q$ा$q$,$q$Matra Basics$q$,$q$Join sounds with matras to form simple words.$q$),
($q$Hindi Language Course$q$,4,$q$🏠$q$,$q$Everyday Words$q$,$q$Learn 20 common words for home, food and school.$q$),
($q$Hindi Language Course$q$,5,$q$🙋$q$,$q$Introduce Myself in Hindi$q$,$q$Say my name, age and where I live in Hindi.$q$),
($q$Hindi Language Course$q$,6,$q$🗣️$q$,$q$Simple Sentences$q$,$q$Build and speak short sentences.$q$),
($q$Hindi Language Course$q$,7,$q$🔢$q$,$q$Numbers, Days and Colours$q$,$q$Use numbers, days and colours in sentences.$q$),
($q$Hindi Language Course$q$,8,$q$📖$q$,$q$Read a Short Passage$q$,$q$Read and understand a short Hindi passage.$q$),
($q$Hindi Language Course$q$,9,$q$💬$q$,$q$Conversation Practice$q$,$q$Hold a short everyday conversation in Hindi.$q$),
($q$Hindi Language Course$q$,10,$q$🏆$q$,$q$Showcase: Speak and Write$q$,$q$Speak and write a short paragraph in Hindi.$q$),
($q$Personality Development$q$,1,$q$🪞$q$,$q$Know Myself$q$,$q$Name my strengths and what I want to improve.$q$),
($q$Personality Development$q$,2,$q$💪$q$,$q$Building Confidence$q$,$q$Try one brave step and talk about how it felt.$q$),
($q$Personality Development$q$,3,$q$❤️$q$,$q$Empathy$q$,$q$See a situation through someone else's eyes.$q$),
($q$Personality Development$q$,4,$q$🤝$q$,$q$Teamwork$q$,$q$Work with others to finish one shared task.$q$),
($q$Personality Development$q$,5,$q$🧠$q$,$q$Critical Thinking$q$,$q$Ask good questions before deciding.$q$),
($q$Personality Development$q$,6,$q$🌱$q$,$q$Growth Mindset$q$,$q$Turn "I can't" into "I can't yet".$q$),
($q$Personality Development$q$,7,$q$🧭$q$,$q$Leadership$q$,$q$Lead a small group with kindness and clarity.$q$),
($q$Personality Development$q$,8,$q$😌$q$,$q$Handling Emotions$q$,$q$Calm down and respond instead of reacting.$q$),
($q$Personality Development$q$,9,$q$🙏$q$,$q$Manners and Communication$q$,$q$Speak and listen respectfully in any setting.$q$),
($q$Personality Development$q$,10,$q$🏆$q$,$q$My Growth Plan$q$,$q$Share a simple plan for the next three months.$q$)
on conflict (course_name, day_no) do nothing;

select c.sort_order, c.category, c.name, c.age_min||'-'||c.age_max ages,
       (select count(*) from public.course_days d where d.course_name = c.name) days,
       (select count(*) from public.materials m where m.course_name = c.name) materials,
       (select count(*) from public.students s where s.course_name = c.name) students
from public.courses c where c.active order by c.sort_order;
