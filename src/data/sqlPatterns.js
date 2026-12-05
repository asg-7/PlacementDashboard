export const SQL_TOPICS = [
  'Query foundations',
  'Filtering & logic',
  'Aggregation',
  'Joins',
  'Subqueries',
  'CTEs',
  'Window functions',
  'Set operations',
  'Date & string operations',
  'Data analysis patterns',
  'Advanced querying',
  'Query quality'
];

export const SQL_DIALECTS = ['PostgreSQL', 'MySQL', 'SQL Server', 'SQLite'];

export const sqlPatternsData = [
  {
    id: 'sql-foundations',
    name: 'Query foundations',
    color: '#00E5FF',
    description: 'Core projection, deduplication, row filtering, sorting, and result slicing.',
    order: 1,
    children: [
      {
        id: 'sql-foundations-select',
        name: 'SELECT, aliases & DISTINCT',
        description: 'Project specific columns, rename outputs with AS, and remove duplicate result rows.',
        dialect: 'PostgreSQL / MySQL / SQLite / SQL Server',
        queryTemplate: 'SELECT DISTINCT department_id AS dept_id, role_title\nFROM employees;',
        interviewPrompt: 'Return unique job titles or distinct customer cities without duplicate rows.',
        prerequisites: 'None (start here)',
        problems: [
          { id: 'sql-lc-1757', title: 'Recyclable and Low Fat Products', link: 'https://leetcode.com/problems/recyclable-and-low-fat-products/', platform: 'LeetCode SQL' },
          { id: 'sql-bolt-1', title: 'SQLBolt Lesson 1: SELECT queries 101', link: 'https://sqlbolt.com/lesson/select_queries_introduction', platform: 'SQLBolt' }
        ]
      },
      {
        id: 'sql-foundations-where-order-limit',
        name: 'WHERE, ORDER BY & LIMIT',
        description: 'Filter rows before grouping/sorting, order results deterministically, and cap output rows.',
        dialect: 'PostgreSQL / MySQL / SQLite',
        queryTemplate: 'SELECT name, salary\nFROM employees\nWHERE active = TRUE\nORDER BY salary DESC, name ASC\nLIMIT 10;',
        interviewPrompt: 'Find the top K highest-paid active employees or latest N transactions.',
        prerequisites: 'SELECT basics',
        problems: [
          { id: 'sql-lc-584', title: 'Find Customer Referee', link: 'https://leetcode.com/problems/find-customer-referee/', platform: 'LeetCode SQL' },
          { id: 'sql-hr-select-1', title: 'Revising the Select Query I', link: 'https://www.hackerrank.com/challenges/revising-the-select-query/problem', platform: 'HackerRank SQL' }
        ]
      }
    ]
  },
  {
    id: 'sql-filtering',
    name: 'Filtering & logic',
    color: '#38BDF8',
    description: 'Boolean predicates, range/pattern matching, conditional branching, and NULL three-valued logic.',
    order: 2,
    children: [
      {
        id: 'sql-filtering-predicates',
        name: 'AND/OR, IN, BETWEEN & LIKE',
        description: 'Combine predicates with explicit parentheses, test membership, inclusive ranges, and wildcards.',
        dialect: 'PostgreSQL / MySQL / SQLite / SQL Server',
        queryTemplate: "SELECT * FROM orders\nWHERE status IN ('paid', 'shipped')\n  AND created_at BETWEEN '2026-01-01' AND '2026-12-31'\n  AND customer_name LIKE 'A%';",
        interviewPrompt: 'Filter orders in a date range belonging to specific statuses and name prefixes.',
        prerequisites: 'Query foundations',
        problems: [
          { id: 'sql-lc-595', title: 'Big Countries', link: 'https://leetcode.com/problems/big-countries/', platform: 'LeetCode SQL' },
          { id: 'sql-dl-twitter-hist', title: 'Histogram of Tweets', link: 'https://datalemur.com/questions/sql-histogram-tweets', platform: 'DataLemur' }
        ]
      },
      {
        id: 'sql-filtering-case-null',
        name: 'CASE WHEN & NULL handling',
        description: 'Bucket values conditionally and safely handle NULLs with IS NULL, COALESCE, and NULLIF.',
        dialect: 'PostgreSQL / MySQL / SQLite / SQL Server',
        queryTemplate: "SELECT id,\n  COALESCE(discount, 0) AS effective_discount,\n  CASE WHEN amount >= 1000 THEN 'High' ELSE 'Standard' END AS tier\nFROM invoices\nWHERE cancelled_at IS NULL;",
        interviewPrompt: 'Categorize transactions into tiers and avoid division-by-zero or NULL comparison traps.',
        prerequisites: 'WHERE predicates',
        problems: [
          { id: 'sql-lc-1873', title: 'Calculate Special Bonus', link: 'https://leetcode.com/problems/calculate-special-bonus/', platform: 'LeetCode SQL' },
          { id: 'sql-ss-salaries', title: 'Salaries Differences', link: 'https://platform.stratascratch.com/coding/10308-salaries-differences', platform: 'StrataScratch' }
        ]
      }
    ]
  },
  {
    id: 'sql-aggregation',
    name: 'Aggregation',
    color: '#ADFF2F',
    description: 'Summarize groups with COUNT/SUM/AVG, filter aggregates with HAVING, and pivot conditionally.',
    order: 3,
    children: [
      {
        id: 'sql-agg-groupby-having',
        name: 'COUNT/SUM/AVG, GROUP BY & HAVING',
        description: 'Aggregate rows per group key and filter grouped summaries with HAVING (never WHERE).',
        dialect: 'PostgreSQL / MySQL / SQLite / SQL Server',
        queryTemplate: 'SELECT customer_id, COUNT(*) AS order_count, SUM(amount) AS total_spend\nFROM orders\nGROUP BY customer_id\nHAVING COUNT(*) >= 3;',
        interviewPrompt: 'Find customers with at least N orders or departments whose average salary exceeds X.',
        prerequisites: 'Filtering & logic',
        problems: [
          { id: 'sql-lc-596', title: 'Classes More Than 5 Students', link: 'https://leetcode.com/problems/classes-more-than-5-students/', platform: 'LeetCode SQL' },
          { id: 'sql-lc-1141', title: 'User Activity for the Past 30 Days I', link: 'https://leetcode.com/problems/user-activity-for-the-past-30-days-i/', platform: 'LeetCode SQL' }
        ]
      },
      {
        id: 'sql-agg-conditional',
        name: 'Conditional aggregation',
        description: 'Compute conversion rates and multi-metric summaries using SUM(CASE WHEN ... THEN 1 ELSE 0 END).',
        dialect: 'PostgreSQL / MySQL / SQLite / SQL Server',
        queryTemplate: "SELECT country,\n  COUNT(*) AS total_users,\n  SUM(CASE WHEN verified = 1 THEN 1 ELSE 0 END) AS verified_users,\n  ROUND(100.0 * SUM(CASE WHEN verified = 1 THEN 1 ELSE 0 END) / COUNT(*), 2) AS pct_verified\nFROM users\nGROUP BY country;",
        interviewPrompt: 'Calculate approval rate, confirmation rate, or pass/fail counts in a single table scan.',
        prerequisites: 'GROUP BY & CASE WHEN',
        problems: [
          { id: 'sql-lc-1934', title: 'Confirmation Rate', link: 'https://leetcode.com/problems/confirmation-rate/', platform: 'LeetCode SQL' },
          { id: 'sql-dl-signup-rate', title: 'Signup Activation Rate', link: 'https://datalemur.com/questions/signup-confirmation-rate', platform: 'DataLemur' }
        ]
      }
    ]
  },
  {
    id: 'sql-joins',
    name: 'Joins',
    color: '#FFB800',
    description: 'Combine normalized tables safely without accidental row explosion or dropped NULL matches.',
    order: 4,
    children: [
      {
        id: 'sql-joins-basic',
        name: 'INNER, LEFT, RIGHT & FULL JOIN',
        description: 'Match related rows while choosing whether unmatched left/right rows are preserved.',
        dialect: 'PostgreSQL / SQL Server (MySQL emulates FULL via UNION)',
        queryTemplate: 'SELECT c.id, c.name, COUNT(o.id) AS orders_count\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.id\nGROUP BY c.id, c.name;',
        interviewPrompt: 'List all customers including those with zero orders; filter join condition vs WHERE carefully.',
        prerequisites: 'Aggregation',
        problems: [
          { id: 'sql-lc-175', title: 'Combine Two Tables', link: 'https://leetcode.com/problems/combine-two-tables/', platform: 'LeetCode SQL' },
          { id: 'sql-lc-1581', title: 'Customer Who Visited but Did Not Make Any Transactions', link: 'https://leetcode.com/problems/customer-who-visited-but-did-not-make-any-transactions/', platform: 'LeetCode SQL' }
        ]
      },
      {
        id: 'sql-joins-self-anti-semi',
        name: 'Self joins, anti joins & semi joins',
        description: 'Compare rows within the same table (manager/prev day) or find missing relationships cleanly.',
        dialect: 'PostgreSQL / MySQL / SQLite / SQL Server',
        queryTemplate: '-- Anti-join: users with zero orders\nSELECT u.id, u.email\nFROM users u\nLEFT JOIN orders o ON o.user_id = u.id\nWHERE o.id IS NULL;',
        interviewPrompt: 'Find employees earning more than their manager, or users who never placed an order.',
        prerequisites: 'LEFT JOIN',
        problems: [
          { id: 'sql-lc-181', title: 'Employees Earning More Than Their Managers', link: 'https://leetcode.com/problems/employees-earning-more-than-their-managers/', platform: 'LeetCode SQL' },
          { id: 'sql-lc-183', title: 'Customers Who Never Order', link: 'https://leetcode.com/problems/customers-who-never-order/', platform: 'LeetCode SQL' }
        ]
      }
    ]
  },
  {
    id: 'sql-subqueries',
    name: 'Subqueries',
    color: '#B04AFF',
    description: 'Nest scalar, list, and correlated existence checks cleanly and avoid NULL traps in NOT IN.',
    order: 5,
    children: [
      {
        id: 'sql-subqueries-scalar-in',
        name: 'Scalar & IN subqueries',
        description: 'Compare against a single aggregated value or a non-null set of keys.',
        dialect: 'PostgreSQL / MySQL / SQLite / SQL Server',
        queryTemplate: 'SELECT name, salary\nFROM employees\nWHERE salary > (SELECT AVG(salary) FROM employees);',
        interviewPrompt: 'Find products priced above average or orders from top-tier regions.',
        prerequisites: 'Aggregation',
        problems: [
          { id: 'sql-lc-619', title: 'Biggest Single Number', link: 'https://leetcode.com/problems/biggest-single-number/', platform: 'LeetCode SQL' }
        ]
      },
      {
        id: 'sql-subqueries-correlated-exists',
        name: 'Correlated subqueries & EXISTS / NOT EXISTS',
        description: 'Evaluate row-by-row existence without NULL pitfalls (prefer NOT EXISTS over NOT IN).',
        dialect: 'PostgreSQL / MySQL / SQLite / SQL Server',
        queryTemplate: 'SELECT c.id, c.name\nFROM customers c\nWHERE NOT EXISTS (\n  SELECT 1 FROM orders o WHERE o.customer_id = c.id\n);',
        interviewPrompt: 'Find items with no matching events even when foreign keys may contain NULL.',
        prerequisites: 'Joins & Subqueries',
        problems: [
          { id: 'sql-lc-570', title: 'Managers with at Least 5 Direct Reports', link: 'https://leetcode.com/problems/managers-with-at-least-5-direct-reports/', platform: 'LeetCode SQL' }
        ]
      }
    ]
  },
  {
    id: 'sql-ctes',
    name: 'CTEs',
    color: '#FF2D6D',
    description: 'Structure multi-step SQL pipelines with readable WITH blocks and recursive hierarchies.',
    order: 6,
    children: [
      {
        id: 'sql-ctes-multi',
        name: 'Basic & multiple CTEs',
        description: 'Break complex queries into named intermediate relations for clarity and maintainability.',
        dialect: 'PostgreSQL / MySQL 8+ / SQLite / SQL Server',
        queryTemplate: 'WITH monthly_rev AS (\n  SELECT DATE_TRUNC(\'month\', created_at) AS m, SUM(amount) AS rev\n  FROM orders\n  GROUP BY 1\n)\nSELECT m, rev FROM monthly_rev ORDER BY m;',
        interviewPrompt: 'Compute user totals first, then filter or join against benchmarks in a second step.',
        prerequisites: 'Subqueries & Joins',
        problems: [
          { id: 'sql-lc-1174', title: 'Immediate Food Delivery II', link: 'https://leetcode.com/problems/immediate-food-delivery-ii/', platform: 'LeetCode SQL' },
          { id: 'sql-dl-avg-review', title: 'Average Review Ratings', link: 'https://datalemur.com/questions/sql-avg-review-ratings', platform: 'DataLemur' }
        ]
      },
      {
        id: 'sql-ctes-recursive',
        name: 'Recursive CTEs',
        description: 'Traverse org charts, category trees, or generate continuous date/number series.',
        dialect: 'PostgreSQL / MySQL 8+ / SQLite / SQL Server',
        queryTemplate: 'WITH RECURSIVE org AS (\n  SELECT id, manager_id, 0 AS depth FROM employees WHERE manager_id IS NULL\n  UNION ALL\n  SELECT e.id, e.manager_id, o.depth + 1\n  FROM employees e JOIN org o ON e.manager_id = o.id\n)\nSELECT * FROM org;',
        interviewPrompt: 'Find all subordinates under a VP or generate missing calendar dates in a series.',
        prerequisites: 'Basic CTEs & UNION ALL',
        problems: [
          { id: 'sql-lc-1384', title: 'Total Sales Amount by Year (Date Series)', link: 'https://leetcode.com/problems/total-sales-amount-by-year/', platform: 'LeetCode SQL' }
        ]
      }
    ]
  },
  {
    id: 'sql-windows',
    name: 'Window functions',
    color: '#22C55E',
    description: 'Compute rankings, lag/lead comparisons, and running aggregates without collapsing rows.',
    order: 7,
    children: [
      {
        id: 'sql-windows-ranking',
        name: 'ROW_NUMBER, RANK & DENSE_RANK',
        description: 'Assign deterministic positions or tie-aware ranks within each PARTITION BY group.',
        dialect: 'PostgreSQL / MySQL 8+ / SQLite / SQL Server',
        queryTemplate: 'SELECT department, name, salary,\n  DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS rnk\nFROM employees;',
        interviewPrompt: 'Find top 3 salaries per department (handling ties correctly with DENSE_RANK).',
        prerequisites: 'CTEs',
        problems: [
          { id: 'sql-lc-185', title: 'Department Top Three Salaries', link: 'https://leetcode.com/problems/department-top-three-salaries/', platform: 'LeetCode SQL' },
          { id: 'sql-lc-178', title: 'Rank Scores', link: 'https://leetcode.com/problems/rank-scores/', platform: 'LeetCode SQL' }
        ]
      },
      {
        id: 'sql-windows-offset-frame',
        name: 'LAG, LEAD, running totals & moving averages',
        description: 'Compare previous/next events or compute rolling window frames (ROWS BETWEEN).',
        dialect: 'PostgreSQL / MySQL 8+ / SQLite / SQL Server',
        queryTemplate: 'SELECT day, revenue,\n  LAG(revenue) OVER (ORDER BY day) AS prev_day,\n  SUM(revenue) OVER (ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW) AS rolling_7d\nFROM daily_sales;',
        interviewPrompt: 'Compute month-over-month growth, consecutive day temperature jumps, or 7-day rolling average.',
        prerequisites: 'Window ranking basics',
        problems: [
          { id: 'sql-lc-1321', title: 'Restaurant Growth (7-day Moving Average)', link: 'https://leetcode.com/problems/restaurant-growth/', platform: 'LeetCode SQL' },
          { id: 'sql-dl-yoy-growth', title: 'Y-on-Y Growth Rate', link: 'https://datalemur.com/questions/yoy-growth-rate', platform: 'DataLemur' }
        ]
      }
    ]
  },
  {
    id: 'sql-sets',
    name: 'Set operations',
    color: '#F97316',
    description: 'Combine, intersect, or subtract compatible query result sets cleanly.',
    order: 8,
    children: [
      {
        id: 'sql-sets-union-intersect-except',
        name: 'UNION, UNION ALL, INTERSECT & EXCEPT',
        description: 'Prefer UNION ALL when duplicates are impossible/desired; use INTERSECT/EXCEPT for set membership.',
        dialect: 'PostgreSQL / SQLite / SQL Server (MySQL 8.0.31+)',
        queryTemplate: 'SELECT user_id FROM web_signups\nEXCEPT\nSELECT user_id FROM churned_users;',
        interviewPrompt: 'Combine active sources or find users present in Q1 but absent in Q2.',
        prerequisites: 'Query foundations',
        problems: [
          { id: 'sql-lc-602', title: 'Friend Requests II: Who Has the Most Friends', link: 'https://leetcode.com/problems/friend-requests-ii-who-has-the-most-friends/', platform: 'LeetCode SQL' }
        ]
      }
    ]
  },
  {
    id: 'sql-datestring',
    name: 'Date & string operations',
    color: '#EC4899',
    description: 'Truncate timestamps, compute date diffs, and normalize messy text columns.',
    order: 9,
    children: [
      {
        id: 'sql-datestring-dates',
        name: 'Date truncation & date arithmetic',
        description: 'Bucket timestamps by day/week/month and calculate elapsed intervals portably.',
        dialect: 'PostgreSQL (DATE_TRUNC) / MySQL (DATE_FORMAT, DATEDIFF)',
        queryTemplate: "-- PostgreSQL\nSELECT DATE_TRUNC('month', order_date) AS month, COUNT(*)\nFROM orders\nWHERE order_date >= CURRENT_DATE - INTERVAL '90 days'\nGROUP BY 1;",
        interviewPrompt: 'Group events by month, find users active within N days of signup, or calculate tenure.',
        prerequisites: 'Aggregation',
        problems: [
          { id: 'sql-lc-197', title: 'Rising Temperature', link: 'https://leetcode.com/problems/rising-temperature/', platform: 'LeetCode SQL' },
          { id: 'sql-lc-550', title: 'Game Play Analysis IV', link: 'https://leetcode.com/problems/game-play-analysis-iv/', platform: 'LeetCode SQL' }
        ]
      },
      {
        id: 'sql-datestring-strings',
        name: 'String parsing, extraction & cleaning',
        description: 'Normalize case, trim whitespace, split/extract substrings, and validate formats.',
        dialect: 'PostgreSQL / MySQL / SQLite',
        queryTemplate: 'SELECT user_id,\n  CONCAT(UPPER(LEFT(TRIM(name), 1)), LOWER(SUBSTRING(TRIM(name), 2))) AS clean_name\nFROM users;',
        interviewPrompt: 'Fix improperly capitalized user names or filter valid email domains.',
        prerequisites: 'Filtering & logic',
        problems: [
          { id: 'sql-lc-1667', title: 'Fix Names in a Table', link: 'https://leetcode.com/problems/fix-names-in-a-table/', platform: 'LeetCode SQL' },
          { id: 'sql-lc-1517', title: 'Find Users With Valid E-Mails', link: 'https://leetcode.com/problems/find-users-with-valid-e-mails/', platform: 'LeetCode SQL' }
        ]
      }
    ]
  },
  {
    id: 'sql-analysis',
    name: 'Data analysis patterns',
    color: '#14B8A6',
    description: 'High-frequency analytics interview archetypes: dedupe, top-N, retention, funnels, and islands.',
    order: 10,
    children: [
      {
        id: 'sql-analysis-dedupe-topn',
        name: 'Deduplication & Top-N per group',
        description: 'Keep only the latest/highest row per entity using ROW_NUMBER() inside a CTE.',
        dialect: 'PostgreSQL / MySQL 8+ / SQLite / SQL Server',
        queryTemplate: 'WITH ranked AS (\n  SELECT *, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY updated_at DESC) AS rn\n  FROM profiles\n)\nSELECT * FROM ranked WHERE rn = 1;',
        interviewPrompt: 'Deduplicate event logs keeping the latest record per user, or get top 2 items per category.',
        prerequisites: 'Window functions & CTEs',
        problems: [
          { id: 'sql-lc-1070', title: 'Product Sales Analysis III', link: 'https://leetcode.com/problems/product-sales-analysis-iii/', platform: 'LeetCode SQL' },
          { id: 'sql-dl-top-artists', title: 'Top 5 Artists', link: 'https://datalemur.com/questions/top-fans-rank', platform: 'DataLemur' }
        ]
      },
      {
        id: 'sql-analysis-cohort-funnel',
        name: 'Cohort retention & conversion funnels',
        description: 'Anchor users to their first-seen cohort date and measure step-by-step drop-off.',
        dialect: 'PostgreSQL / MySQL 8+',
        queryTemplate: 'WITH first_seen AS (\n  SELECT user_id, MIN(event_date) AS cohort_date FROM events GROUP BY user_id\n)\nSELECT f.cohort_date, COUNT(DISTINCT f.user_id) AS cohort_size,\n  COUNT(DISTINCT CASE WHEN e.event_date = f.cohort_date + 1 THEN e.user_id END) AS d1_retained\nFROM first_seen f LEFT JOIN events e ON e.user_id = f.user_id\nGROUP BY f.cohort_date;',
        interviewPrompt: 'Compute Day-1 / Week-1 retention by signup cohort or signup-to-purchase funnel conversion.',
        prerequisites: 'Date arithmetic & conditional aggregation',
        problems: [
          { id: 'sql-dl-user-retention', title: 'Active User Retention', link: 'https://datalemur.com/questions/user-retention', platform: 'DataLemur' }
        ]
      },
      {
        id: 'sql-analysis-gaps-islands',
        name: 'Gaps & islands / consecutive days',
        description: 'Group consecutive dates or IDs by subtracting ROW_NUMBER() from the sequence value.',
        dialect: 'PostgreSQL / MySQL 8+ / SQL Server',
        queryTemplate: 'WITH seq AS (\n  SELECT DISTINCT user_id, login_date,\n    login_date - (ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY login_date))::int AS grp\n  FROM logins\n)\nSELECT user_id, MIN(login_date) AS streak_start, MAX(login_date) AS streak_end, COUNT(*) AS streak_len\nFROM seq GROUP BY user_id, grp HAVING COUNT(*) >= 3;',
        interviewPrompt: 'Find all users with 3+ consecutive active days or detect stadium/seat streaks.',
        prerequisites: 'Window functions & Date arithmetic',
        problems: [
          { id: 'sql-lc-180', title: 'Consecutive Numbers', link: 'https://leetcode.com/problems/consecutive-numbers/', platform: 'LeetCode SQL' },
          { id: 'sql-lc-601', title: 'Human Traffic of Stadium', link: 'https://leetcode.com/problems/human-traffic-of-stadium/', platform: 'LeetCode SQL' }
        ]
      }
    ]
  },
  {
    id: 'sql-advanced',
    name: 'Advanced querying',
    color: '#A78BFA',
    description: 'Pivot-style reporting, conditional ranking, and hierarchical graph/tree queries.',
    order: 11,
    children: [
      {
        id: 'sql-advanced-pivot-rank',
        name: 'Pivot-style aggregation & conditional ranking',
        description: 'Transform long key-value metrics into wide columns and rank subsets selectively.',
        dialect: 'PostgreSQL (FILTER) / MySQL / SQL Server (PIVOT)',
        queryTemplate: "SELECT month,\n  SUM(amount) FILTER (WHERE channel = 'web') AS web_rev,\n  SUM(amount) FILTER (WHERE channel = 'mobile') AS mobile_rev\nFROM sales GROUP BY month;",
        interviewPrompt: 'Pivot monthly revenue by department or channel without hardcoding procedural loops.',
        prerequisites: 'Conditional aggregation & Window functions',
        problems: [
          { id: 'sql-lc-1179', title: 'Reformat Department Table', link: 'https://leetcode.com/problems/reformat-department-table/', platform: 'LeetCode SQL' }
        ]
      },
      {
        id: 'sql-advanced-hierarchy',
        name: 'Hierarchical & median/percentile queries',
        description: 'Walk tree structures and compute exact medians using cumulative frequencies or PERCENTILE_CONT.',
        dialect: 'PostgreSQL / SQL Server / MySQL 8+',
        queryTemplate: 'SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY salary) AS median_salary\nFROM employees;',
        interviewPrompt: 'Compute median salary without built-in MEDIAN() or find leaf/inner/root tree nodes.',
        prerequisites: 'Recursive CTEs & Window functions',
        problems: [
          { id: 'sql-lc-608', title: 'Tree Node', link: 'https://leetcode.com/problems/tree-node/', platform: 'LeetCode SQL' },
          { id: 'sql-dl-median', title: 'Median Google Search Frequency', link: 'https://datalemur.com/questions/median-search-frequency', platform: 'DataLemur' }
        ]
      }
    ]
  },
  {
    id: 'sql-quality',
    name: 'Query quality',
    color: '#60A5FA',
    description: 'Indexes, EXPLAIN plans, join cardinality hygiene, SARGable predicates, and ACID transactions.',
    order: 12,
    children: [
      {
        id: 'sql-quality-indexes-plans',
        name: 'Index basics, query plans & avoiding scans',
        description: 'Write SARGable WHERE clauses (avoid wrapping indexed columns in functions) and read EXPLAIN.',
        dialect: 'PostgreSQL (EXPLAIN ANALYZE) / MySQL (EXPLAIN)',
        queryTemplate: "-- SARGable (uses index on created_at)\nSELECT * FROM orders\nWHERE created_at >= '2026-01-01' AND created_at < '2026-02-01';",
        interviewPrompt: 'Why does WHERE YEAR(created_at) = 2026 defeat a B-Tree index, and how do composite index column orders work?',
        prerequisites: 'Query foundations & Joins',
        problems: [
          { id: 'sql-hr-btree-concept', title: 'Database Indexes & Query Plans Drill (Manual Practice)', link: 'https://www.postgresql.org/docs/current/using-explain.html', platform: 'PostgreSQL Docs' }
        ]
      },
      {
        id: 'sql-quality-cardinality-tx',
        name: 'Join cardinality & transaction basics',
        description: 'Prevent M:N join fan-out before aggregating and understand ACID isolation levels.',
        dialect: 'PostgreSQL / MySQL / SQL Server',
        queryTemplate: 'BEGIN;\nUPDATE accounts SET balance = balance - 100 WHERE id = 1 AND balance >= 100;\nUPDATE accounts SET balance = balance + 100 WHERE id = 2;\nCOMMIT;',
        interviewPrompt: 'Why did a SUM(revenue) double after joining a 1:N shipments table, and how do you fix it?',
        prerequisites: 'Joins & Aggregation',
        problems: [
          { id: 'sql-bolt-review', title: 'SQLBolt Joins & Multi-table Aggregation Review', link: 'https://sqlbolt.com/lesson/select_queries_with_aggregates_pt_2', platform: 'SQLBolt' }
        ]
      }
    ]
  }
];
