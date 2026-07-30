export const projectAuditData = [
  {
    id: "tataSteel",
    name: "Tata Steel Random Forest",
    subtitle: "Machine Delay & Breakdown Analysis System (80% accuracy)",
    tech: "Python, Scikit-learn, Random Forest, SHAP",
    questions: [
      { id: "q1", question: "What does each function in the codebase actually do line-by-line?" },
      { id: "q2", question: "Why Random Forest over XGBoost, CatBoost, or Logistic Regression?" },
      { id: "q3", question: "How did you handle missing values, sensor noise, and outliers?" },
      { id: "q4", question: "What specific features were engineered and why?" },
      { id: "q5", question: "How did you split train/test datasets to prevent data leakage?" },
      { id: "q6", question: "What does 80% accuracy actually mean here? What were precision & recall?" },
      { id: "q7", question: "How did you deploy it, and what is the full production tech stack?" },
      { id: "q8", question: "What would you do differently if given 6 more months on this project?" }
    ]
  },
  {
    id: "evBattery",
    name: "EV Battery Anomaly Detector",
    subtitle: "Battery Diagnostics & Thermal Forecasting (31% lower false positives)",
    tech: "Python, Isolation Forest, LSTM, Streamlit, SQLite",
    questions: [
      { id: "q1", question: "Why Isolation Forest for anomaly detection instead of One-Class SVM or Autoencoders?" },
      { id: "q2", question: "How does Isolation Forest work under the hood (tree isolation, path lengths)?" },
      { id: "q3", question: "Why is anomaly detection unsupervised here?" },
      { id: "q4", question: "How did you calculate the 31% false positive reduction benchmark?" },
      { id: "q5", question: "What features (voltage, current, temperature derivative) went into the model?" },
      { id: "q6", question: "How does the LSTM model forecast battery thermal runaway?" },
      { id: "q7", question: "How is sensor telemetry stored and queried in SQLite?" },
      { id: "q8", question: "How would you handle streaming real-time IoT telemetry from thousands of vehicles?" }
    ]
  },
  {
    id: "salaryPredictor",
    name: "Salary Predictor (ResumeIQ)",
    subtitle: "IT Salary Prediction & ATS RAG Engine (R² = 0.91)",
    tech: "Python, Linear/Ridge Regression, Random Forest, Streamlit, FastAPI",
    questions: [
      { id: "q1", question: "Why Linear/Ridge/Random Forest regression for salary estimation?" },
      { id: "q2", question: "What does R² = 0.91 mean in plain English for non-technical stakeholders?" },
      { id: "q3", question: "How did you encode categorical variables (location, job tier, experience)?" },
      { id: "q4", question: "How does the RAG vector search work for resume matching?" },
      { id: "q5", question: "What embeddings model and distance metric were used for matching?" },
      { id: "q6", question: "How do you handle multi-page PDF text extraction and formatting edge cases?" },
      { id: "q7", question: "How is the Streamlit / FastAPI web application hosted and deployed?" },
      { id: "q8", question: "How would you scale this to handle 10,000 concurrent candidate resumes?" }
    ]
  },
  {
    id: "signalRank",
    name: "SignalRank (GSSoC / Open Source)",
    subtitle: "Two-pass LLM Ranking System",
    tech: "Python, Vector DB, LLMs, Re-ranking",
    questions: [
      { id: "q1", question: "What were the 5 weighted scoring dimensions used in the first pass?" },
      { id: "q2", question: "Why was a two-pass architecture needed instead of single cosine search?" },
      { id: "q3", question: "What exact open-source contributions or code did you author independently?" },
      { id: "q4", question: "How did you evaluate re-ranking latency vs accuracy trade-offs?" },
      { id: "q5", question: "Can you explain the exact code structure of the pull requests you submitted?" }
    ]
  }
];

export const csFundamentalsData = [
  {
    subject: "DBMS",
    topics: "Normalization (1NF-3NF/BCNF), ACID Properties, Indexing (B+ Trees), Joins & Transactions",
    mcqTarget: 50,
    resource: "Gate Smashers / GeeksforGeeks DBMS Notes"
  },
  {
    subject: "Operating Systems",
    topics: "Processes vs Threads, Deadlocks, Memory Management, Paging, CPU Scheduling",
    mcqTarget: 50,
    resource: "Gate Smashers OS Playlist / GfG Last Minute Notes"
  },
  {
    subject: "Computer Networks",
    topics: "OSI Model, TCP vs UDP, IP Addressing, DNS, HTTP/HTTPS, Routing",
    mcqTarget: 50,
    resource: "Gate Smashers CN Playlist"
  },
  {
    subject: "OOP + SQL",
    topics: "4 Pillars (Encapsulation, Inheritance, Polymorphism, Abstraction), Complex SQL Queries & Window Functions",
    mcqTarget: 20, // 20 SQL queries written independently
    resource: "techTFQ SQL / HackerRank SQL"
  }
];

export const zeroToHeroRoadmap = [
  {
    phase: "Weeks 1-2",
    title: "Programming Fundamentals (No LeetCode Yet)",
    focus: "Write small programs, learn Python data structures from scratch without AI",
    trackers: [
      "Python Basics Mastered (0/20 concepts)",
      "Small Programs Written Without AI (0/20)"
    ]
  },
  {
    phase: "Weeks 3-6",
    title: "Core DSA Patterns (The Foundation)",
    focus: "Spend 30 mins trying independently before watching Striver/NeetCode solutions",
    trackers: [
      "Arrays & Hashing (10 Easy)",
      "Two Pointers & Sliding Window (10 Easy)",
      "Binary Search & Stacks/Queues (10 Easy-Medium)",
      "Linked Lists & Recursion (10 Easy-Medium)"
    ]
  },
  {
    phase: "Weeks 7-12",
    title: "Advanced Patterns + Timed Practice",
    focus: "Trees, Graphs, DP, and Timed Contests — Target 100-120 Independent Solves",
    trackers: [
      "Trees & BST (15 Medium)",
      "Graphs BFS/DFS (15 Medium)",
      "Dynamic Programming (10 Medium)",
      "Mixed Timed Revision (20 Mixed)"
    ]
  }
];

export const noAiRules = {
  allowed: [
    "Official Python documentation & standard library docs",
    "Stack Overflow (reading existing threads for syntax)",
    "LeetCode discussion board (strictly AFTER trying for 30 mins)",
    "Your own handwritten / typed notes"
  ],
  notAllowed: [
    "ChatGPT / AI writing code solutions for you",
    "AI debugging or fixing syntax errors automatically",
    "AI generating entire algorithm implementations",
    "AI explaining concepts without you attempting to solve first"
  ]
};
