/* Move Outdoors — application forms.
   One engine for every programme. Each page holds <form data-apply="airborne"> (or winterdance, evolution, cadence, windhorse, outbound).
   Submissions go to a Google Apps Script web app, which writes a row to the programme's tab in the
   "Move Outdoors · Applications" Google Sheet, emails mail@moveoutdoors.org and sends the applicant a reply.
   Paste the web-app URL below once it is deployed (see apps-script/HOW-TO-SET-UP.md). */
var MO_APPLY_ENDPOINT = "";

(function () {
  var Y = [["yes", "Yes"], ["no", "No"]];
  var HEARD = ["Instagram", "A friend or past participant", "Google search", "The journal", "A climbing gym", "LinkedIn", "YouTube", "Other"];
  var FIT = ["I train most days", "I train 3–4 times a week", "I'm active, not structured", "I'm starting from low"];
  var you = { title: "you", fields: [
    { id: "name", label: "Full name", type: "text", req: 1, ac: "name" },
    { id: "email", label: "Email", type: "email", req: 1, ac: "email" },
    { id: "phone", label: "Phone / WhatsApp", type: "tel", req: 1, ac: "tel", help: "With country code." },
    { id: "dob", label: "Date of birth", type: "date", req: 1 },
    { id: "gender", label: "Gender", type: "select", options: ["Woman", "Man", "Non-binary", "Prefer not to say"] },
    { id: "city", label: "City and country", type: "text", req: 1, ac: "address-level2" },
    { id: "work", label: "What do you do?", type: "text", req: 1, help: "Work, study, or whatever fills your weeks." },
    { id: "social", label: "Instagram or LinkedIn", type: "text", help: "Optional. Helps us know you a little before we talk." }
  ]};
  var emergency = [
    { id: "ec_name", label: "Emergency contact: name", type: "text", req: 1 },
    { id: "ec_rel", label: "Emergency contact: relation", type: "text", req: 1 },
    { id: "ec_phone", label: "Emergency contact: phone", type: "tel", req: 1 }
  ];
  var consent = [
    { id: "c_true", label: "The information I have given is true and complete.", type: "consent", req: 1 },
    { id: "c_contact", label: "Move Outdoors may contact me by email, phone or WhatsApp about this application.", type: "consent", req: 1 }
  ];

  var FORMS = {
    airborne: { name: "Airborne", prefix: "AB", steps: [
      you,
      { title: "body", fields: [
        { id: "height", label: "Height (cm)", type: "number", req: 1, min: 120, max: 220 },
        { id: "weight", label: "Weight (kg)", type: "number", req: 1, min: 35, max: 150, help: "Wings are sized to the pilot's weight, so we need this to plan your equipment." },
        { id: "fitness", label: "How fit are you today?", type: "radio", req: 1, options: FIT },
        { id: "activity", label: "What does a normal week of movement look like for you?", type: "textarea" },
        { id: "medical", label: "Medical conditions, injuries or medication we should know about", type: "textarea", help: "Shared only with your instructors. Write “none” if there are none." , req: 1},
        { id: "heights", label: "How comfortable are you with heights?", type: "scale", req: 1, lo: "very uneasy", hi: "completely at ease" }
      ]},
      { title: "experience", fields: [
        { id: "flown", label: "Have you flown a paraglider before?", type: "radio", req: 1, options: ["Never", "Tandem rides only", "Some training", "I hold a rating"] },
        { id: "flown_more", label: "If yes, tell us where, when and with whom.", type: "textarea" },
        { id: "sports", label: "Other adventure sports you have done", type: "checks", options: ["Trekking", "Mountaineering", "Rock or ice climbing", "Skydiving", "Scuba diving", "Running or cycling", "Motorsport", "None yet"] },
        { id: "fear", label: "Describe a time you were afraid and kept going. What did you do?", type: "textarea", req: 1 }
      ]},
      { title: "why", fields: [
        { id: "why", label: "Why do you want to fly?", type: "textarea", req: 1, help: "Take your time. This is the answer we read most closely." },
        { id: "success", label: "What would make these fourteen days a success for you?", type: "textarea", req: 1 },
        { id: "else", label: "Anything else we should know?", type: "textarea" }
      ]},
      { title: "logistics", fields: [
        { id: "months", label: "Airborne runs once a year between September and November. Which months could you come?", type: "checks", req: 1, options: ["September", "October", "November"] },
        { id: "commit", label: "Can you commit to all fourteen days, arriving in Bir a day early?", type: "radio", req: 1, options: ["Yes", "Probably, I need to confirm leave", "No"] }
      ].concat(emergency, [
        { id: "heard", label: "How did you hear about Airborne?", type: "select", req: 1, options: HEARD }
      ], consent, [
        { id: "c_weather", label: "I understand that progression depends on weather and on my own aptitude, and that certification is awarded on demonstrated proficiency.", type: "consent", req: 1 }
      ])}
    ]},

    winterdance: { name: "Winterdance", prefix: "WD", steps: [
      you,
      { title: "body", fields: [
        { id: "fitness", label: "How fit are you today?", type: "radio", req: 1, options: FIT },
        { id: "activity", label: "What does a normal week of training look like for you?", type: "textarea", req: 1 },
        { id: "medical", label: "Medical conditions, injuries or medication we should know about", type: "textarea", req: 1, help: "Including anything that affects you in cold or at altitude. Write “none” if there are none." },
        { id: "altitude", label: "Highest altitude you have slept at", type: "select", req: 1, options: ["Never above 3,000 m", "3,000–4,000 m", "4,000–5,000 m", "Above 5,000 m"] },
        { id: "cold", label: "Your experience of real cold (below −10 °C)", type: "radio", req: 1, options: ["None", "A few days", "Weeks", "Regularly"] }
      ]},
      { title: "climbing", fields: [
        { id: "rock", label: "Rock or indoor climbing", type: "radio", req: 1, options: ["Never climbed", "Beginner (bouldering or top-rope)", "Lead on rock or plastic", "Experienced outdoors"] },
        { id: "grade", label: "Your usual grade, if you know it", type: "text" },
        { id: "ice", label: "Ice climbing", type: "radio", req: 1, options: ["Never", "One or two days", "A course or a season", "I lead ice"] },
        { id: "gym", label: "Where do you climb or train?", type: "text", help: "Gym, crag or city." },
        { id: "gear", label: "Gear you already own", type: "checks", options: ["Mountaineering boots", "Crampons", "Ice tools", "Harness", "Helmet", "Down jacket", "None yet"] },
        { id: "next", label: "Are you planning an expedition or a winter objective after Winterdance? Tell us.", type: "textarea" }
      ]},
      { title: "why", fields: [
        { id: "why", label: "Why ice? Why now?", type: "textarea", req: 1, help: "This is the answer we read most closely." },
        { id: "success", label: "What would make these days a success for you?", type: "textarea", req: 1 },
        { id: "else", label: "Anything else we should know?", type: "textarea" }
      ]},
      { title: "logistics", fields: [
        { id: "commit", label: "Winterdance runs once a year in deep winter. Can you commit to the full course, arriving in Leh early to acclimatise?", type: "radio", req: 1, options: ["Yes", "Probably, I need to confirm leave", "No"] },
        { id: "minor", label: "Are you under 18?", type: "radio", req: 1, options: ["No", "Yes, a parent or guardian will consent"] }
      ].concat(emergency, [
        { id: "heard", label: "How did you hear about Winterdance?", type: "select", req: 1, options: HEARD }
      ], consent)}
    ]},

    cadence: { name: "Cadence", prefix: "CD", steps: [
      you,
      { title: "body", fields: [
        { id: "fitness", label: "How fit are you today?", type: "radio", req: 1, options: FIT },
        { id: "riding", label: "What does a normal week on the bike look like for you?", type: "textarea", req: 1, help: "How often, how far, how long. Road, gravel, trail or indoor." },
        { id: "longest", label: "Your longest ride, and your biggest day of climbing", type: "text", req: 1 },
        { id: "medical", label: "Medical conditions, injuries or medication we should know about", type: "textarea", req: 1, help: "Cadence is not open to riders with asthma, blood-pressure or cardiac conditions, or a history of severe altitude illness. Write “none” if there are none." },
        { id: "altitude", label: "Highest altitude you have slept at", type: "select", req: 1, options: ["Never above 3,000 m", "3,000–4,000 m", "4,000–5,000 m", "Above 5,000 m"] }
      ]},
      { title: "the ride", fields: [
        { id: "bike", label: "Which bike will you ride?", type: "radio", req: 1, options: ["One of your expedition mountain bikes", "My own bike", "Not sure yet"] },
        { id: "mybike", label: "If your own: make, model and type", type: "text", help: "For example: a hardtail mountain bike, a gravel bike." },
        { id: "height", label: "Your height, for bike sizing", type: "text", req: 1 },
        { id: "line", label: "Which line calls to you?", type: "radio", req: 1, options: ["The Manali line", "The Srinagar line", "Either"] },
        { id: "room", label: "Stay", type: "radio", req: 1, options: ["Twin sharing", "Private quarters, if available"] },
        { id: "high", label: "Have you ridden, trekked or climbed in the high Himalaya before? Tell us.", type: "textarea" }
      ]},
      { title: "why", fields: [
        { id: "why", label: "Why Cadence? Why now?", type: "textarea", req: 1, help: "This is the answer we read most closely." },
        { id: "success", label: "What would make these eleven days a success for you?", type: "textarea", req: 1 },
        { id: "else", label: "Anything else we should know?", type: "textarea" }
      ]},
      { title: "logistics", fields: [
        { id: "commit", label: "Cadence runs once a year, in late August. Can you commit to the full expedition, and ideally arrive a day early?", type: "radio", req: 1, options: ["Yes", "Probably, I need to confirm leave", "No"] }
      ].concat(emergency, [
        { id: "heard", label: "How did you hear about Cadence?", type: "select", req: 1, options: HEARD }
      ], consent)}
    ]},

    windhorse: { name: "Windhorse", prefix: "WH", steps: [
      you,
      { title: "rider", fields: [
        { id: "years", label: "How long have you been riding motorcycles?", type: "radio", req: 1, options: ["Under 2 years", "2–5 years", "5–10 years", "More than 10 years"] },
        { id: "tours", label: "Your longest tours, and the hardest roads you have ridden", type: "textarea", req: 1, help: "Mountain roads, broken tarmac, water crossings, riding at altitude." },
        { id: "himalaya", label: "Have you ridden in Ladakh, Spiti or the high Himalaya before?", type: "radio", req: 1, options: ["Never", "Once", "Several times", "It's home ground"] },
        { id: "altitude", label: "Highest altitude you have slept at", type: "select", req: 1, options: ["Never above 3,000 m", "3,000–4,000 m", "4,000–5,000 m", "Above 5,000 m"] },
        { id: "medical", label: "Medical conditions, injuries or medication we should know about", type: "textarea", req: 1, help: "Including anything that affects you at altitude. Write “none” if there are none." }
      ]},
      { title: "machine", fields: [
        { id: "bike", label: "Your motorcycle: make, model and year", type: "text", req: 1 },
        { id: "cc", label: "Engine", type: "radio", req: 1, options: ["Under 350 cc", "350–500 cc", "500–800 cc", "Over 800 cc"] },
        { id: "rail", label: "How will you get your motorcycle to Jammu?", type: "radio", req: 1, options: ["By rail, to Jammu Tawi", "I'll ride it there", "Not decided yet"] },
        { id: "city", label: "Where will it travel from?", type: "text", req: 1, help: "City or railway station." },
        { id: "pillion", label: "Riding solo or with a pillion?", type: "radio", req: 1, options: ["Solo", "With a pillion"] },
        { id: "gear", label: "Riding gear you own", type: "checks", options: ["Full-face helmet", "Riding jacket", "Riding pants", "Riding boots", "Gloves", "Rain gear"] }
      ]},
      { title: "why", fields: [
        { id: "why", label: "Why Windhorse? Why now?", type: "textarea", req: 1, help: "This is the answer we read most closely." },
        { id: "success", label: "What would make this ride a success for you?", type: "textarea", req: 1 },
        { id: "else", label: "Anything else we should know?", type: "textarea" }
      ]},
      { title: "logistics", fields: [
        { id: "commit", label: "Windhorse runs once a year, in June, for two and a half weeks or more. Can you commit to the full ride?", type: "radio", req: 1, options: ["Yes", "Probably, I need to confirm leave", "No"] }
      ].concat(emergency, [
        { id: "heard", label: "How did you hear about Windhorse?", type: "select", req: 1, options: HEARD }
      ], consent)}
    ]},

    evolution: { name: "Evolution", prefix: "EV", steps: [
      you,
      { title: "body", fields: [
        { id: "fitness", label: "How fit are you today?", type: "radio", req: 1, options: FIT },
        { id: "volume", label: "Your current weekly training: what, how often, how long", type: "textarea", req: 1 },
        { id: "best", label: "Recent benchmarks, if you have them", type: "textarea", help: "A 5 km or 10 km time, a long hike, a race, resting heart rate. Anything you know." },
        { id: "medical", label: "Medical conditions, injuries or medication we should know about", type: "textarea", req: 1, help: "Write “none” if there are none." },
        { id: "sleep", label: "How do you sleep, and how stressful is your work?", type: "textarea" }
      ]},
      { title: "mountains", fields: [
        { id: "history", label: "Your mountain history: treks, climbs, highest point reached", type: "textarea", req: 1 },
        { id: "altitude", label: "Highest altitude you have slept at", type: "select", req: 1, options: ["Never above 3,000 m", "3,000–4,000 m", "4,000–5,000 m", "5,000–6,000 m", "Above 6,000 m"] },
        { id: "skills", label: "Skills you already have", type: "checks", options: ["Crampons and ice axe", "Rope work", "Glacier travel", "Camping above snowline", "First aid", "None yet"] },
        { id: "devices", label: "Devices you use", type: "checks", options: ["Garmin", "Coros", "Apple Watch", "Polar", "Whoop", "None"] },
        { id: "tp", label: "Have you trained with a coach or on TrainingPeaks before?", type: "radio", options: ["Yes", "No"] }
      ]},
      { title: "why", fields: [
        { id: "why", label: "Why a year? Why now?", type: "textarea", req: 1, help: "This is the answer we read most closely." },
        { id: "goal", label: "What would you want to be able to do at the end of the year?", type: "textarea", req: 1 },
        { id: "coach", label: "What do you expect from your coach?", type: "textarea", req: 1 },
        { id: "else", label: "Anything else we should know?", type: "textarea" }
      ]},
      { title: "commitment", fields: [
        { id: "hours", label: "Hours a week you can honestly give to training", type: "radio", req: 1, options: ["4–6", "6–9", "9–12", "More than 12"] },
        { id: "year", label: "Can you commit to twelve months, including the two mountain meetups and the climb at the end?", type: "radio", req: 1, options: ["Yes", "I need to discuss it", "No"] }
      ].concat(emergency, [
        { id: "heard", label: "How did you hear about Evolution?", type: "select", req: 1, options: HEARD }
      ], consent)}
    ]},

    outbound: { name: "Outbound Education", prefix: "OE", steps: [
      { title: "you", fields: [
        { id: "name", label: "Your name", type: "text", req: 1, ac: "name" },
        { id: "role", label: "Your role", type: "text", req: 1, ac: "organization-title" },
        { id: "org", label: "Organisation", type: "text", req: 1, ac: "organization" },
        { id: "email", label: "Work email", type: "email", req: 1, ac: "email" },
        { id: "phone", label: "Phone / WhatsApp", type: "tel", req: 1, ac: "tel" },
        { id: "city", label: "City", type: "text", req: 1 }
      ]},
      { title: "your people", fields: [
        { id: "kind", label: "Who is the programme for?", type: "radio", req: 1, options: ["School students", "College or MBA students", "Corporate team", "Armed forces or government", "Other"] },
        { id: "size", label: "How many participants?", type: "number", req: 1, min: 1, max: 2000 },
        { id: "ages", label: "Age range and roles", type: "text", req: 1, help: "For example: Class 9, or first-line managers aged 28–40." },
        { id: "fitness", label: "General fitness of the group", type: "radio", options: ["Mixed", "Mostly active", "Mostly sedentary", "Don't know"] }
      ]},
      { title: "aims", fields: [
        { id: "aims", label: "What should change in your people because of this programme?", type: "textarea", req: 1, help: "Leadership, trust, decision-making under pressure, belonging. In your own words." },
        { id: "context", label: "What is happening in the team or institution right now?", type: "textarea" },
        { id: "before", label: "Have you run an offsite or outbound programme before? What worked and what didn't?", type: "textarea" }
      ]},
      { title: "shape", fields: [
        { id: "days", label: "How many days do you have?", type: "radio", req: 1, options: ["1–2", "3–4", "5–7", "More than 7", "Not sure yet"] },
        { id: "when", label: "Preferred months", type: "text", req: 1 },
        { id: "where", label: "Any region in mind?", type: "text", help: "Leave blank and we'll propose one." },
        { id: "reports", label: "Would you like individual written reports for each participant?", type: "radio", options: ["Yes", "Let's discuss"] },
        { id: "budget", label: "Indicative budget per participant, if fixed", type: "text" },
        { id: "heard", label: "How did you hear about us?", type: "select", req: 1, options: HEARD.concat(["Delivered with us before"]) },
        { id: "c_contact", label: "Move Outdoors may contact me about this enquiry.", type: "consent", req: 1 }
      ]}
    ]}
  };

  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };

  function field(f, key) {
    var id = key + "-" + f.id, req = f.req ? " required" : "", star = f.req ? ' <i aria-hidden="true">*</i>' : "";
    var help = f.help ? '<small id="' + id + '-h">' + esc(f.help) + "</small>" : "";
    var desc = f.help ? ' aria-describedby="' + id + '-h"' : "";
    if (f.type === "consent")
      return '<label class="f-consent"><input type="checkbox" name="' + f.id + '" id="' + id + '"' + req + '><span>' + esc(f.label) + star + "</span></label>";
    var h = '<div class="f' + (f.type === "textarea" ? " f-wide" : "") + (/radio|checks|scale/.test(f.type) ? " f-wide f-group" : "") + '" data-f="' + f.id + '">';
    if (/radio|checks|scale/.test(f.type)) {
      h += '<fieldset' + desc + '><legend>' + esc(f.label) + star + "</legend>" + help + '<div class="chips' + (f.type === "scale" ? " scale" : "") + '">';
      var opts = f.type === "scale" ? ["1", "2", "3", "4", "5"] : f.options;
      opts.forEach(function (o, i) {
        h += '<label><input type="' + (f.type === "checks" ? "checkbox" : "radio") + '" name="' + f.id + '" value="' + esc(o) + '"' + (f.req && f.type !== "checks" && i === 0 ? req : "") + "><span>" + esc(o) + "</span></label>";
      });
      h += "</div>" + (f.type === "scale" ? '<div class="scale-ends"><span>' + esc(f.lo) + "</span><span>" + esc(f.hi) + "</span></div>" : "") + "</fieldset>";
    } else {
      h += '<label for="' + id + '">' + esc(f.label) + star + "</label>" + help;
      if (f.type === "textarea") h += '<textarea id="' + id + '" name="' + f.id + '" rows="4"' + req + desc + "></textarea>";
      else if (f.type === "select") h += '<select id="' + id + '" name="' + f.id + '"' + req + desc + '><option value="">Choose…</option>' + f.options.map(function (o) { return "<option>" + esc(o) + "</option>"; }).join("") + "</select>";
      else h += '<input id="' + id + '" name="' + f.id + '" type="' + f.type + '"' + (f.ac ? ' autocomplete="' + f.ac + '"' : "") + (f.min != null ? ' min="' + f.min + '"' : "") + (f.max != null ? ' max="' + f.max + '"' : "") + (f.type === "tel" ? ' inputmode="tel"' : "") + req + desc + ">";
    }
    return h + '<em class="err" aria-live="polite"></em></div>';
  }

  function value(form, f) {
    if (f.type === "checks") return Array.prototype.slice.call(form.querySelectorAll('[name="' + f.id + '"]:checked')).map(function (i) { return i.value; }).join(", ");
    if (f.type === "radio" || f.type === "scale") { var c = form.querySelector('[name="' + f.id + '"]:checked'); return c ? c.value : ""; }
    if (f.type === "consent") return form.querySelector('[name="' + f.id + '"]').checked ? "Yes" : "";
    var el = form.querySelector('[name="' + f.id + '"]'); return el ? el.value.trim() : "";
  }

  function init(form) {
    var key = form.getAttribute("data-apply"), cfg = FORMS[key]; if (!cfg) return;
    var steps = cfg.steps, cur = 0, store = "mo-apply-" + key;
    form.noValidate = true;
    form.innerHTML =
      '<ol class="f-prog">' + steps.map(function (s, i) { return '<li data-i="' + i + '"><span>' + (i + 1) + "</span>" + esc(s.title) + "</li>"; }).join("") + '<li data-i="' + steps.length + '"><span>' + (steps.length + 1) + "</span>review</li></ol>" +
      steps.map(function (s, i) { return '<section class="f-step" data-step="' + i + '"' + (i ? " hidden" : "") + '><div class="f-grid">' + s.fields.map(function (f) { return field(f, key); }).join("") + "</div></section>"; }).join("") +
      '<section class="f-step f-review" data-step="' + steps.length + '" hidden><p class="f-note">Read it through once. You can go back and change anything.</p><div class="f-sum"></div></section>' +
      '<div class="f-nav"><button type="button" class="btn ghost f-back" hidden>back</button><span class="f-count mono"></span><button type="button" class="btn f-next">next</button><button type="submit" class="btn f-send" hidden>send application</button></div>' +
      '<div class="f-done" hidden></div>';

    var $ = function (s) { return form.querySelector(s); }, $$ = function (s) { return Array.prototype.slice.call(form.querySelectorAll(s)); };

    /* draft: kept only in this browser */
    try {
      var d = JSON.parse(localStorage.getItem(store) || "{}");
      Object.keys(d).forEach(function (k) {
        $$('[name="' + k + '"]').forEach(function (el) {
          if (el.type === "checkbox" && el.value === "on") el.checked = d[k] === true;
          else if (el.type === "checkbox" || el.type === "radio") el.checked = [].concat(d[k]).indexOf(el.value) > -1;
          else el.value = d[k];
        });
      });
    } catch (e) {}
    form.addEventListener("input", function () {
      try {
        var d = {};
        $$("input,select,textarea").forEach(function (el) {
          if (!el.name) return;
          if (el.type === "checkbox" && el.value === "on") d[el.name] = el.checked;
          else if (el.type === "checkbox") { d[el.name] = d[el.name] || []; if (el.checked) d[el.name].push(el.value); }
          else if (el.type === "radio") { if (el.checked) d[el.name] = el.value; }
          else d[el.name] = el.value;
        });
        localStorage.setItem(store, JSON.stringify(d));
      } catch (e) {}
    });

    function check(i) {
      var ok = true, first = null;
      steps[i].fields.forEach(function (f) {
        var v = value(form, f), wrap = form.querySelector('[data-f="' + f.id + '"]') || form.querySelector('[name="' + f.id + '"]').closest("label");
        var msg = "";
        if (f.req && !v) msg = f.type === "consent" ? "Please confirm." : "Required.";
        else if (v && f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) msg = "Check the email address.";
        else if (v && f.type === "tel" && v.replace(/\D/g, "").length < 8) msg = "Check the number.";
        else if (v && f.type === "number" && ((f.min != null && +v < f.min) || (f.max != null && +v > f.max))) msg = "Between " + f.min + " and " + f.max + ".";
        var err = wrap && wrap.querySelector(".err");
        if (err) err.textContent = msg;
        if (wrap) wrap.classList.toggle("bad", !!msg);
        if (msg) { ok = false; if (!first) first = wrap; }
      });
      if (first) { first.scrollIntoView({ block: "center", behavior: "smooth" }); var el = first.querySelector("input,select,textarea"); if (el) el.focus({ preventScroll: true }); }
      return ok;
    }

    function answers() {
      var out = [];
      steps.forEach(function (s) { s.fields.forEach(function (f) { out.push({ section: s.title, id: f.id, label: f.label, value: value(form, f) }); }); });
      return out;
    }

    function show(i, quiet) {
      cur = i;
      $$(".f-step").forEach(function (s) { s.hidden = +s.getAttribute("data-step") !== i; });
      $$(".f-prog li").forEach(function (li) { var n = +li.getAttribute("data-i"); li.className = n < i ? "done" : n === i ? "now" : ""; });
      $(".f-back").hidden = i === 0;
      $(".f-next").hidden = i === steps.length;
      $(".f-send").hidden = i !== steps.length;
      $(".f-count").textContent = i < steps.length ? "step " + (i + 1) + " of " + (steps.length + 1) : "last step";
      if (i === steps.length) {
        var html = "", sec = "";
        answers().forEach(function (a) {
          if (/^c_/.test(a.id)) return;
          if (a.section !== sec) { if (sec) html += "</dl>"; sec = a.section; html += "<h4>" + esc(sec) + "</h4><dl>"; }
          html += "<dt>" + esc(a.label) + "</dt><dd>" + (a.value ? esc(a.value) : "<span>—</span>") + "</dd>";
        });
        $(".f-sum").innerHTML = html + "</dl>";
      }
      if (!quiet) form.scrollIntoView({ block: "start", behavior: "smooth" });
    }

    $(".f-next").addEventListener("click", function () { if (check(cur)) show(cur + 1); });
    $(".f-back").addEventListener("click", function () { show(cur - 1); });

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var btn = $(".f-send"); btn.disabled = true; btn.textContent = "sending…";
      var ref = cfg.prefix + "-" + new Date().getFullYear() + "-" + Date.now().toString(36).slice(-5).toUpperCase();
      var a = answers(), get = function (id) { var x = a.filter(function (q) { return q.id === id; })[0]; return x ? x.value : ""; };
      var payload = { programme: cfg.name, key: key, ref: ref, page: location.href, submitted: new Date().toString(), answers: a };
      var text = cfg.name + " application · " + ref + "\n\n" + a.filter(function (q) { return !/^c_/.test(q.id); }).map(function (q) { return q.label + "\n" + (q.value || "—"); }).join("\n\n");
      var done = function () {
        try { localStorage.removeItem(store); } catch (e) {}
        $$(".f-step,.f-nav,.f-prog").forEach(function (n) { n.hidden = true; });
        var d = $(".f-done"); d.hidden = false;
        d.innerHTML = "<h3>received.</h3><p>Thank you, " + esc(get("name").split(" ")[0] || "") + ". Your reference is <b>" + esc(ref) + "</b>. A copy of your answers is on its way to " + esc(get("email")) + ". We read every application ourselves, and we will write to you personally.</p>";
        d.scrollIntoView({ block: "center", behavior: "smooth" });
      };
      var fail = function () {
        btn.disabled = false; btn.textContent = "send application";
        var d = $(".f-done"); d.hidden = false; d.className = "f-done f-fail";
        d.innerHTML = "<h3>it didn't go through.</h3><p>Your answers are safe in this browser. Copy them and email them to <b>mail@moveoutdoors.org</b>, or try again in a minute.</p><button type=\"button\" class=\"btn f-copy\">copy my answers</button><pre></pre>";
        d.querySelector("pre").textContent = text;
        d.querySelector(".f-copy").addEventListener("click", function () {
          var b = this; try { navigator.clipboard.writeText(text).then(function () { b.textContent = "copied"; }, function () { b.textContent = "select the text below"; }); } catch (e) { b.textContent = "select the text below"; }
        });
      };
      if (!MO_APPLY_ENDPOINT) { fail(); return; }
      try {
        fetch(MO_APPLY_ENDPOINT, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) }).then(done, fail);
      } catch (e) { fail(); }
    });
    show(0, true);
  }

  Array.prototype.slice.call(document.querySelectorAll("form[data-apply]")).forEach(init);
})();
