# 🎓 Examia

### Plan Better. Study Smarter. Achieve More.

**Examia** is a modern examination preparation and student productivity platform built to help students organize their academic journey, manage revision activities, track progress, and prepare effectively for examinations.

🌐 **Live Demo:** https://examia-virid.vercel.app/

---

## ✨ Features

- 📅 **Study Timetable** — Organize lessons and revision sessions.
- ⏳ **Exam Countdown** — Keep track of upcoming examinations.
- 🎯 **Daily Objectives** — Set and monitor daily study goals.
- 📚 **Revision Tracker** — Track topics and revision progress.
- 📊 **Subject Performance** — Monitor academic scores and targets.
- 🧠 **Focus Sessions** — Use structured study and break sessions.
- 🗓️ **Calendar View** — Visualize your study schedule.
- 📝 **Study Notes** — Keep important study comments and notes.
- ☁️ **Cloud Synchronization** — Keep your study data synchronized with your account.
- 📤 **Data Management** — Export and import your planner data.
- 🖨️ **Printable Timetable** — Print your weekly study schedule.

## 🚀 Live Application

Experience Examia:

**https://examia-virid.vercel.app/**

## 🛠️ Technology Stack

- HTML5
- CSS3
- JavaScript
- Supabase Authentication
- Supabase PostgreSQL Database
- Vercel Deployment

## 📂 Project Structure

```text
examia/
├── index.html
├── styles.css
├── app.js
├── config.js
├── supabase/
│   └── schema.sql
└── README.md
```

## ⚙️ Getting Started

### 1. Clone the repository

```bash
git clone YOUR_REPOSITORY_URL
cd examia
```

### 2. Configure Supabase

Create a Supabase project and execute the SQL statements in:

```text
supabase/schema.sql
```

### 3. Configure environment credentials

Open `config.js` and provide your Supabase project URL and publishable key:

```javascript
window.HORAIRE_SUPABASE = {
  url: "YOUR_SUPABASE_PROJECT_URL",
  anonKey: "YOUR_SUPABASE_PUBLISHABLE_KEY"
};
```

Never expose your Supabase secret or service-role key in frontend code.

### 4. Run locally

Open `index.html` in your browser or use the VS Code Live Server extension.

## 🔐 Data and Security

Examia uses Supabase authentication and PostgreSQL for account-based cloud storage.

Row Level Security (RLS) ensures authenticated users can access only their own workspace records.

## 🎯 Vision

The goal of Examia is to make examination preparation more organized, measurable, and productive by bringing essential student planning tools together in one platform.

## 🤝 Contributions

Suggestions, improvements, and contributions are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Commit your changes.
4. Submit a pull request.

## 📄 License

This project is available under the MIT License.

---

**Built to make every study session count.**

⭐ If Examia helps you organize your academic journey, consider giving the repository a star.
