/* ==========================================================================
   NEXTMOVE INDIA — script.js
   Single source of truth for navigation, FAQ, hero preview switcher,
   lead capture (Google Sheet + GA4 + WhatsApp), and scroll polish.
   ========================================================================== */

(function () {
  'use strict';

  // ===== MOBILE MENU (single handler — prevents double-toggle bugs) =====
  function initMobileMenu() {
    const hamburger = document.getElementById('hamburger');
    const mobileMenu = document.getElementById('mobileMenu');
    if (!hamburger || !mobileMenu) return;

    function setOpen(isOpen) {
      mobileMenu.classList.toggle('open', isOpen);
      mobileMenu.classList.toggle('active', isOpen);
      hamburger.setAttribute('aria-expanded', String(isOpen));
      mobileMenu.setAttribute('aria-hidden', String(!isOpen));
      hamburger.innerHTML = isOpen ? '&#10005;' : '&#9776;';
    }

    hamburger.addEventListener('click', function () {
      const next = !mobileMenu.classList.contains('open') && !mobileMenu.classList.contains('active');
      setOpen(next);
    });

    mobileMenu.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () {
        setOpen(false);
      });
    });
  }

  // ===== NAVBAR SCROLL SHADOW =====
  function initNavbarShadow() {
    const navbar = document.querySelector('.navbar');
    if (!navbar) return;
    function update() {
      navbar.classList.toggle('scrolled', window.scrollY > 12);
    }
    window.addEventListener('scroll', update, { passive: true });
    update();
  }

  // ===== INTERACTIVE HERO TRACK PREVIEW SWITCHER =====
  const TRACK_DATA = {
    '3-5': {
      title: 'Tiny Talkers Phonics Club',
      badge: 'Ages 3–5',
      desc: 'Play-based phonics, first English sentences and guided listening activities designed for preschool learners.',
      steps: [
        ['1', 'Sound & Rhythm Warm-Up', 'Interactive phonics sounds, rhymes and playful turn-taking.'],
        ['2', 'Guided Speaking Games', 'Short sentence prompts using visuals, props and simple stories.'],
        ['3', 'Parent-Friendly Wrap-Up', 'One easy speaking habit to practise casually at home.']
      ],
      rhythm: '3 live classes / week · 2 learn + 1 practice',
      href: '/tiny-talkers.html'
    },
    '6-8': {
      title: 'Smart Speakers Story World',
      badge: 'Ages 6–8',
      desc: 'Conversational English, storytelling and mini-presentations to help early primary learners participate actively.',
      steps: [
        ['1', 'Vocabulary & Opener', 'Everyday phrases introduced through pictures and short dialogue.'],
        ['2', 'Storytelling Practice', 'Learners structure and share a short story with teacher prompts.'],
        ['3', 'Constructive Feedback', 'Clear encouragement on pronunciation, clarity and expression.']
      ],
      rhythm: '3 live classes / week · 2 learn + 1 practice',
      href: '/smart-speakers.html'
    },
    '9-12': {
      title: 'Young Leaders Academy',
      badge: 'Ages 9–12',
      desc: 'Structured public speaking, persuasive storytelling, early debate and confident classroom presentation skills.',
      steps: [
        ['1', 'Speech Structure Lab', 'How to open clearly, build a point and close memorably.'],
        ['2', 'Live Speaking & Debate', 'Timed speaking rounds, group discussion and active listening.'],
        ['3', 'Specific Coaching Notes', 'Actionable tips on pacing, voice projection and eye contact.']
      ],
      rhythm: '3 live classes / week · 2 learn + 1 practice',
      href: '/young-leaders.html'
    },
    '13-17': {
      title: 'Elite Anchors & Influencers',
      badge: 'Ages 13–17',
      desc: 'Stage anchoring, structured debate, persuasive presentations and interview readiness for teenagers.',
      steps: [
        ['1', 'Framing & Delivery', 'Audience awareness, tone control and structured argumentation.'],
        ['2', 'Anchoring & Mock Stage', 'Live hosting prompts, rebuttal rounds and presentation practice.'],
        ['3', 'Direct Feedback Loop', 'Targeted critique on clarity, body language and structure.']
      ],
      rhythm: '3 live classes / week · 2 learn + 1 practice',
      href: '/elite-anchors-influencers.html'
    },
    'ai': {
      title: 'AI Learning for Kids & Teens',
      badge: 'Ages 5–17',
      desc: 'Age-appropriate AI literacy, prompt writing, creative projects, privacy awareness and responsible AI habits.',
      steps: [
        ['1', 'Concept & Safety Check', 'Understand how AI works, privacy basics and critical thinking.'],
        ['2', 'Guided Prompt Project', 'Write clear prompts and evaluate answers with teacher guidance.'],
        ['3', 'Explain & Reflect', 'Learners present what they kept, edited or verified themselves.']
      ],
      rhythm: 'Live online · Worldwide enquiries welcome',
      href: '/ai-classes-for-kids.html'
    },
    'hindi': {
      title: 'Hindi Language Course',
      badge: 'All Ages',
      desc: 'Beginner to advanced online Hindi covering speaking, listening, vocabulary, grammar, reading and writing.',
      steps: [
        ['1', 'Conversation Warm-Up', 'Natural spoken Hindi prompts suited to the learner level.'],
        ['2', 'Guided Language Practice', 'Vocabulary, sentence framing, reading and script practice.'],
        ['3', 'Weekly Revision Target', 'Simple practice focus between live sessions.']
      ],
      rhythm: 'Live online · Kids, teens & adults worldwide',
      href: '/hindi-language-classes.html'
    }
  };

  function initTrackPreview() {
    const tabs = document.querySelectorAll('.track-tab[data-track]');
    if (!tabs.length) return;

    const titleEl = document.getElementById('previewTrackTitle');
    const badgeEl = document.getElementById('previewTrackBadge');
    const descEl = document.getElementById('previewTrackDesc');
    const stepsEl = document.getElementById('previewTrackSteps');
    const rhythmEl = document.getElementById('previewTrackRhythm');
    const linkEl = document.getElementById('previewTrackLink');

    function render(key) {
      const data = TRACK_DATA[key];
      if (!data) return;
      tabs.forEach(function (t) {
        const active = t.dataset.track === key;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      if (titleEl) titleEl.textContent = data.title;
      if (badgeEl) badgeEl.textContent = data.badge;
      if (descEl) descEl.textContent = data.desc;
      if (rhythmEl) rhythmEl.textContent = data.rhythm;
      if (linkEl) linkEl.setAttribute('href', data.href);
      if (stepsEl) {
        stepsEl.innerHTML = data.steps.map(function (s) {
          return (
            '<div class="session-step">' +
              '<span class="session-step-num" aria-hidden="true">' + s[0] + '</span>' +
              '<div><strong>' + s[1] + '</strong><span>' + s[2] + '</span></div>' +
            '</div>'
          );
        }).join('');
      }
    }

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        render(tab.dataset.track);
      });
    });
  }

  // ===== FAQ TOGGLE (accessible, works across multiple groups) =====
  window.toggleFaq = function (btn) {
    if (!btn) return;
    const answer = btn.nextElementSibling;
    if (!answer) return;
    const willOpen = !answer.classList.contains('open');

    document.querySelectorAll('.faq-item').forEach(function (item) {
      const q = item.querySelector('.faq-q');
      const a = item.querySelector('.faq-a');
      if (!q || !a || q === btn) return;
      a.classList.remove('open');
      q.classList.remove('open');
      q.setAttribute('aria-expanded', 'false');
    });

    answer.classList.toggle('open', willOpen);
    btn.classList.toggle('open', willOpen);
    btn.setAttribute('aria-expanded', String(willOpen));
  };

  // ===== DEMO FORM SUBMIT (preserves existing Apps Script endpoint + GA4 + WhatsApp) =====
  window.handleFormSubmit = function (e) {
    if (e) e.preventDefault();

    const form = document.getElementById('bookingForm');
    const success = document.getElementById('formSuccess');
    if (!form) return;

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const parentName = document.getElementById('parentName')?.value.trim() || '';
    const email = document.getElementById('parentEmail')?.value.trim() || '';
    const phone = document.getElementById('phoneNumber')?.value.trim() || '';
    const childName = document.getElementById('childName')?.value.trim() || '';
    const age = document.getElementById('childAge')?.value || '';
    const city = document.getElementById('cityName')?.value.trim() || '';
    const country = document.getElementById('countryName')?.value.trim() || '';
    const timeZone = document.getElementById('timeZone')?.value.trim() || '';
    const goal = document.getElementById('learningGoal')?.value || '';

    if (typeof gtag === 'function') {
      gtag('event', 'generate_lead', {
        event_category: 'lead',
        lead_type: 'free_demo',
        learning_goal: goal,
        child_age: age,
        city: city
      });
    }

    const formData = new FormData(form);
    formData.append('formType', 'demo');
    const source = (window.nmiSource && window.nmiSource()) || {};
    formData.append('leadSource', source.source || '');
    formData.append('firstPage', source.page || '');

    fetch('https://script.google.com/macros/s/AKfycbx7l_O_wTLCANdUHs3bbd0p_ChBSFQY64PQYDX64fDA3U49ubzlvMDyEYtirORBzpGb7g/exec', {
      method: 'POST',
      mode: 'no-cors',
      body: formData
    }).catch(function (err) {
      console.error('Lead capture failed:', err);
    });

    form.style.display = 'none';
    if (success) {
      success.style.display = 'block';
      success.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    const msg = encodeURIComponent(
      'Hi! I just submitted the NextMove India FREE Demo enquiry.\n' +
      'Parent: ' + parentName + '\n' +
      'Email: ' + email + '\n' +
      'Learner: ' + childName + '\n' +
      'Age: ' + age + '\n' +
      'Course: ' + goal + '\n' +
      'WhatsApp: ' + phone + '\n' +
      'City: ' + city + '\n' +
      'Country: ' + country + '\n' +
      'Time zone: ' + timeZone + '\n' +
      'Please help me with the next available demo slot.'
    );
    window.open('https://wa.me/919682420506?text=' + msg, '_blank', 'noopener,noreferrer');
  };

  // ===== LEAD CTA ANALYTICS =====
  document.addEventListener('click', function (e) {
    const link = e.target.closest('a');
    if (!link || typeof gtag !== 'function') return;
    const href = link.getAttribute('href') || '';
    if (href.includes('wa.me')) {
      gtag('event', 'whatsapp_click', { event_category: 'lead', link_text: (link.textContent || '').trim().slice(0, 80) });
    }
    if (href.includes('#demo-form')) {
      gtag('event', 'demo_cta_click', { event_category: 'lead', link_text: (link.textContent || '').trim().slice(0, 80) });
    }
  });

  // ===== SAFE PROGRESSIVE INIT =====
  document.addEventListener('DOMContentLoaded', function () {
    initMobileMenu();
    initNavbarShadow();
    initTrackPreview();
  });
})();
