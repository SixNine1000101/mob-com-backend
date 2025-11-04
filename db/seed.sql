-- Sample seed data for testing

-- Insert sample users (passwords are 'password123' hashed with bcrypt)
INSERT INTO users (name, username, password_hash, course, year, bio) VALUES
('Alice Johnson', 'alice', '$2a$10$YourHashedPasswordHere', 'Computer Science', 3, 'Love coding and coffee!'),
('Bob Smith', 'bob', '$2a$10$YourHashedPasswordHere', 'Engineering', 2, 'Building the future'),
('Carol White', 'carol', '$2a$10$YourHashedPasswordHere', 'Business', 4, 'Entrepreneurship enthusiast'),
('David Brown', 'david', '$2a$10$YourHashedPasswordHere', 'Arts', 1, 'Creative mind');

-- Insert sample posts
INSERT INTO posts (user_id, content, created_at) VALUES
(1, 'Just finished my programming assignment! Who else is up late coding? 💻', datetime('now', '-2 hours')),
(2, 'Looking for study partners for the upcoming exams. Anyone interested?', datetime('now', '-5 hours')),
(3, 'Great networking event today! Met so many inspiring people. 🎉', datetime('now', '-1 day')),
(1, 'Does anyone know where the library closes today?', datetime('now', '-3 days')),
(4, 'New art exhibition opening next week! Can''t wait to showcase my work! 🎨', datetime('now', '-4 days'));

-- Insert sample comments
INSERT INTO comments (post_id, user_id, content, created_at) VALUES
(1, 2, 'Me too! This assignment is tough but interesting', datetime('now', '-1 hour')),
(1, 3, 'Good luck! You got this!', datetime('now', '-30 minutes')),
(2, 1, 'I''m interested! What subject?', datetime('now', '-4 hours')),
(3, 4, 'Sounds amazing! Wish I could have attended', datetime('now', '-23 hours'));

-- Insert sample likes
INSERT INTO likes (post_id, user_id) VALUES
(1, 2), (1, 3), (1, 4),
(2, 1), (2, 3),
(3, 1), (3, 2), (3, 4),
(4, 2), (5, 1), (5, 2), (5, 3);

-- Insert sample forum posts
INSERT INTO forum_posts (user_id, category, title, content, anonymous, votes, created_at) VALUES
(1, 'Academic', 'Best study techniques for finals?', 'What study methods work best for you during exam season? Looking for tips!', 0, 5, datetime('now', '-2 days')),
(NULL, 'Campus Life', 'Food recommendations near campus', 'What are your favorite places to eat around campus?', 1, 8, datetime('now', '-3 days')),
(3, 'Career', 'Internship opportunities', 'Anyone know of good internship programs for business students?', 0, 3, datetime('now', '-5 days')),
(NULL, 'General', 'Mental health resources', 'Where can students get mental health support on campus?', 1, 12, datetime('now', '-1 week'));

-- Insert sample forum comments
INSERT INTO forum_comments (forum_post_id, user_id, content, anonymous, created_at) VALUES
(1, 2, 'Pomodoro technique works great for me!', 0, datetime('now', '-1 day')),
(1, NULL, 'I use flashcards and practice tests', 1, datetime('now', '-1 day')),
(2, 4, 'Try the cafe on 5th street, amazing coffee!', 0, datetime('now', '-2 days')),
(3, 1, 'Check the career center, they have lots of listings', 0, datetime('now', '-4 days'));

-- Note: In production, you should:
-- 1. Generate proper bcrypt hashes for passwords
-- 2. Use realistic timestamps
-- 3. Add more diverse sample data
-- 4. Consider privacy implications of sample data

-- To hash a password in Node.js:
-- const bcrypt = require('bcryptjs');
-- const hash = await bcrypt.hash('password123', 10);
-- console.log(hash);