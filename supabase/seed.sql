-- Engineerak seed data. Run AFTER the three migrations. Safe to run again (it skips rows that exist).
-- Everything marked [PLACEHOLDER] is sample text, not real engineering content.
-- The "Bisect a line" drawing is the sample you supplied.

insert into public.subjects (id, name_en, name_ar, slug, sort_order) values
  ('11111111-1111-4111-8111-000000000001', 'Engineering Drawing', 'الرسم الهندسي', 'engineering-drawing', 1),
  ('11111111-1111-4111-8111-000000000002', 'Descriptive Geometry', 'الهندسة الوصفية', 'descriptive-geometry', 2)
on conflict do nothing;

insert into public.topics (id, subject_id, name_en, name_ar, sort_order) values
  ('22222222-2222-4222-8222-000000000001', '11111111-1111-4111-8111-000000000001', 'Geometric constructions', 'الإنشاءات الهندسية', 1),
  ('22222222-2222-4222-8222-000000000002', '11111111-1111-4111-8111-000000000002', 'Orthographic projection', 'الإسقاط العمودي', 1)
on conflict do nothing;

-- ---------- drawings ----------
insert into public.drawings (id, slug, title_en, title_ar, type, difficulty, subject_id, sheet_code, is_published, data) values
('44444444-4444-4444-8444-000000000001', 'bisect-a-line', 'Bisect a line', 'تنصيف مستقيم', 'geometric', 'easy',
 '11111111-1111-4111-8111-000000000001', 'SAMPLE-01', true,
 $json${
  "version": 1,
  "canvas": { "width": 297, "height": 210 },
  "meta": { "title_en": "Bisect a line", "title_ar": "تنصيف مستقيم", "type": "geometric" },
  "steps": [
    { "n": 1, "title_en": "Draw the line AB", "text_en": "Draw AB, 80 mm long.", "title_ar": "ارسم المستقيم AB", "text_ar": "ارسم AB بطول 80 مم." },
    { "n": 2, "title_en": "Draw two arcs", "text_en": "Compass at A and then B, radius more than half AB.", "tip_en": "Keep the same radius for both arcs.", "mistake_en": "A radius smaller than half AB: the arcs won't meet." }
  ],
  "elements": [
    { "id": "ab", "step": 1, "role": "visible", "type": "line", "from": [108, 105], "to": [188, 105] },
    { "id": "A", "step": 1, "role": "label", "type": "point", "at": [108, 105], "label": "A" },
    { "id": "B", "step": 1, "role": "label", "type": "point", "at": [188, 105], "label": "B" },
    { "id": "arcA", "step": 2, "role": "construction", "type": "arc", "center": [108, 105], "r": 50, "start": -60, "end": 60 },
    { "id": "arcB", "step": 2, "role": "construction", "type": "arc", "center": [188, 105], "r": 50, "start": 120, "end": 240 }
  ]
 }$json$::jsonb),
('44444444-4444-4444-8444-000000000002', 'placeholder-drawing-a', '[PLACEHOLDER] Sample drawing A', '[PLACEHOLDER] رسمة تجريبية أ', 'orthographic', 'medium',
 '11111111-1111-4111-8111-000000000002', 'SAMPLE-02', true,
 $json${
  "version": 1, "canvas": { "width": 297, "height": 210 },
  "meta": { "title_en": "[PLACEHOLDER] Sample drawing A", "type": "orthographic" },
  "steps": [
    { "n": 1, "title_en": "[PLACEHOLDER] Step one", "text_en": "[PLACEHOLDER] Replace with a real drawing." },
    { "n": 2, "title_en": "[PLACEHOLDER] Step two", "text_en": "[PLACEHOLDER] Replace with a real drawing." }
  ],
  "elements": [
    { "id": "l1", "step": 1, "role": "visible", "type": "line", "from": [100, 100], "to": [200, 100] },
    { "id": "c1", "step": 2, "role": "construction", "type": "circle", "center": [150, 100], "r": 30 }
  ]
 }$json$::jsonb),
('44444444-4444-4444-8444-000000000003', 'placeholder-drawing-b', '[PLACEHOLDER] Sample drawing B', '[PLACEHOLDER] رسمة تجريبية ب', 'isometric', 'hard',
 '11111111-1111-4111-8111-000000000001', 'SAMPLE-03', true,
 $json${
  "version": 1, "canvas": { "width": 297, "height": 210 },
  "meta": { "title_en": "[PLACEHOLDER] Sample drawing B", "type": "isometric" },
  "steps": [
    { "n": 1, "title_en": "[PLACEHOLDER] Step one", "text_en": "[PLACEHOLDER] Replace with a real drawing." },
    { "n": 2, "title_en": "[PLACEHOLDER] Step two", "text_en": "[PLACEHOLDER] Replace with a real drawing." }
  ],
  "elements": [
    { "id": "p1", "step": 1, "role": "visible", "type": "polygon", "points": [[120, 80], [180, 80], [180, 130], [120, 130]] },
    { "id": "h1", "step": 2, "role": "hidden", "type": "line", "from": [120, 105], "to": [180, 105] }
  ]
 }$json$::jsonb)
on conflict do nothing;

-- ---------- one sheet that uses every question type ----------
insert into public.sheets (id, title_en, title_ar, subject_id, sheet_number, mode, difficulty, is_published) values
  ('55555555-5555-4555-8555-000000000001', '[PLACEHOLDER] Sample sheet', '[PLACEHOLDER] شيت تجريبي',
   '11111111-1111-4111-8111-000000000001', 1, 'practice', 'easy', true)
on conflict do nothing;

insert into public.questions (id, sheet_id, sort_order, type, prompt_en, prompt_ar, options, hint_en, hint_ar, max_attempts, linked_drawing_id, linked_step, parent_question_id) values
 ('66666666-6666-4666-8666-000000000001','55555555-5555-4555-8555-000000000001',1,'mcq','[PLACEHOLDER] Multiple choice question','[PLACEHOLDER] سؤال اختيار من متعدد',
  '[{"id":"a","text_en":"[PLACEHOLDER] Option A","text_ar":"[PLACEHOLDER] أ"},{"id":"b","text_en":"[PLACEHOLDER] Option B","text_ar":"[PLACEHOLDER] ب"},{"id":"c","text_en":"[PLACEHOLDER] Option C","text_ar":"[PLACEHOLDER] ج"}]',
  '[PLACEHOLDER] Hint','[PLACEHOLDER] تلميح',2,'44444444-4444-4444-8444-000000000001',2,null),
 ('66666666-6666-4666-8666-000000000002','55555555-5555-4555-8555-000000000001',2,'true_false','[PLACEHOLDER] True or false question','[PLACEHOLDER] صح أو غلط',null,null,null,2,null,null,null),
 ('66666666-6666-4666-8666-000000000003','55555555-5555-4555-8555-000000000001',3,'numeric','[PLACEHOLDER] Numeric question (sample answer: 45 mm, tolerance 0.5)','[PLACEHOLDER] سؤال رقمي',null,'[PLACEHOLDER] Hint','[PLACEHOLDER] تلميح',2,null,null,null),
 ('66666666-6666-4666-8666-000000000004','55555555-5555-4555-8555-000000000001',4,'order_steps','[PLACEHOLDER] Put the steps in order','[PLACEHOLDER] رتّب الخطوات',
  '[{"id":"s1","text_en":"[PLACEHOLDER] Step 1","text_ar":"[PLACEHOLDER] خطوة 1"},{"id":"s2","text_en":"[PLACEHOLDER] Step 2","text_ar":"[PLACEHOLDER] خطوة 2"},{"id":"s3","text_en":"[PLACEHOLDER] Step 3","text_ar":"[PLACEHOLDER] خطوة 3"}]',
  null,null,2,null,null,null),
 ('66666666-6666-4666-8666-000000000005','55555555-5555-4555-8555-000000000001',5,'multipart','[PLACEHOLDER] Multi-part question','[PLACEHOLDER] سؤال متعدد الأجزاء',null,null,null,2,null,null,null),
 ('66666666-6666-4666-8666-000000000006','55555555-5555-4555-8555-000000000001',1,'mcq','[PLACEHOLDER] Part (a), multiple choice','[PLACEHOLDER] الجزء أ',
  '[{"id":"a","text_en":"[PLACEHOLDER] Option A","text_ar":"[PLACEHOLDER] أ"},{"id":"b","text_en":"[PLACEHOLDER] Option B","text_ar":"[PLACEHOLDER] ب"}]',
  null,null,2,null,null,'66666666-6666-4666-8666-000000000005'),
 ('66666666-6666-4666-8666-000000000007','55555555-5555-4555-8555-000000000001',2,'numeric','[PLACEHOLDER] Part (b), numeric','[PLACEHOLDER] الجزء ب',null,null,null,2,null,null,'66666666-6666-4666-8666-000000000005'),
 ('66666666-6666-4666-8666-000000000008','55555555-5555-4555-8555-000000000001',6,'drawing','[PLACEHOLDER] Draw it on paper, then check the solution step by step','[PLACEHOLDER] ارسمها على ورق وبعدين قارن بالحل',null,null,null,1,'44444444-4444-4444-8444-000000000001',2,null)
on conflict do nothing;

-- Answer keys (students cannot read this table)
insert into public.question_keys (question_id, correct_answer, option_explanations, solution_en, solution_ar, tolerance, unit) values
 ('66666666-6666-4666-8666-000000000001','{"value":"b"}',
  '{"a":{"en":"[PLACEHOLDER] Why A is wrong.","ar":"[PLACEHOLDER] ليه أ غلط."},"b":{"en":"[PLACEHOLDER] Why B is right.","ar":"[PLACEHOLDER] ليه ب صح."},"c":{"en":"[PLACEHOLDER] Why C is wrong.","ar":"[PLACEHOLDER] ليه ج غلط."}}',
  '[PLACEHOLDER] Worked solution.','[PLACEHOLDER] الحل بالتفصيل.',null,null),
 ('66666666-6666-4666-8666-000000000002','{"value":true}',
  '{"true":{"en":"[PLACEHOLDER] Why true is right.","ar":"[PLACEHOLDER] ليه صح."},"false":{"en":"[PLACEHOLDER] Why false is wrong.","ar":"[PLACEHOLDER] ليه غلط."}}',
  '[PLACEHOLDER] Worked solution.','[PLACEHOLDER] الحل بالتفصيل.',null,null),
 ('66666666-6666-4666-8666-000000000003','{"value":45}',
  '{"correct":{"en":"[PLACEHOLDER] Why 45 mm is right.","ar":"[PLACEHOLDER] ليه 45 مم صح."},"wrong":{"en":"[PLACEHOLDER] Check your units and measurement.","ar":"[PLACEHOLDER] راجع الوحدات والقياس."}}',
  '[PLACEHOLDER] Worked solution.','[PLACEHOLDER] الحل بالتفصيل.',0.5,'mm'),
 ('66666666-6666-4666-8666-000000000004','{"value":["s1","s2","s3"]}',
  '{"correct":{"en":"[PLACEHOLDER] Why this order works.","ar":"[PLACEHOLDER] ليه الترتيب ده صح."},"wrong":{"en":"[PLACEHOLDER] Something is out of order.","ar":"[PLACEHOLDER] في خطوة مش في مكانها."}}',
  '[PLACEHOLDER] Worked solution.','[PLACEHOLDER] الحل بالتفصيل.',null,null),
 ('66666666-6666-4666-8666-000000000006','{"value":"a"}',
  '{"a":{"en":"[PLACEHOLDER] Why A is right.","ar":"[PLACEHOLDER] ليه أ صح."},"b":{"en":"[PLACEHOLDER] Why B is wrong.","ar":"[PLACEHOLDER] ليه ب غلط."}}',
  '[PLACEHOLDER] Worked solution.','[PLACEHOLDER] الحل بالتفصيل.',null,null),
 ('66666666-6666-4666-8666-000000000007','{"value":10}',
  '{"correct":{"en":"[PLACEHOLDER] Why 10 is right.","ar":"[PLACEHOLDER] ليه 10 صح."},"wrong":{"en":"[PLACEHOLDER] Try again.","ar":"[PLACEHOLDER] جرّب تاني."}}',
  '[PLACEHOLDER] Worked solution.','[PLACEHOLDER] الحل بالتفصيل.',0.1,'mm'),
 ('66666666-6666-4666-8666-000000000008',null,
  '{"correct":{"en":"Nice. That is the drawing.","ar":"تمام. دي الرسمة."},"wrong":{"en":"Not yet. Follow the steps again.","ar":"لسه. اتبع الخطوات تاني."}}',
  '[PLACEHOLDER] Open the drawing and compare each step.','[PLACEHOLDER] افتح الرسمة وقارن كل خطوة.',null,null)
on conflict do nothing;

-- ---------- lessons ----------
insert into public.lessons (id, topic_id, title_en, title_ar, body_en, body_ar, related_drawing_ids, is_published, sort_order) values
 ('77777777-7777-4777-8777-000000000001','22222222-2222-4222-8222-000000000001','[PLACEHOLDER] Lesson one','[PLACEHOLDER] الدرس الأول',
  '[PLACEHOLDER] Lesson notes go here (Markdown).','[PLACEHOLDER] ملاحظات الدرس هنا.', array['44444444-4444-4444-8444-000000000001']::uuid[], true, 1),
 ('77777777-7777-4777-8777-000000000002','22222222-2222-4222-8222-000000000002','[PLACEHOLDER] Lesson two','[PLACEHOLDER] الدرس الثاني',
  '[PLACEHOLDER] Lesson notes go here (Markdown).','[PLACEHOLDER] ملاحظات الدرس هنا.', array['44444444-4444-4444-8444-000000000002']::uuid[], true, 1)
on conflict do nothing;
-- site_settings already has its single row (created in 0001).
