/* Coding interview patterns from the ground up, in Java. Running example: a list of bank transactions (account,
   amount, time) that most problems are phrased over. Written 2026-11-14 (master upskill hub gap: coding problems).
   General knowledge only. The tracker's NeetCode list is the practice; this deck teaches the patterns behind it. */
const DECK = {
  key: "coding",
  title: "Coding Patterns",
  eyebrow: "Big-O, hashing, two pointers, stacks, graphs, DP · coding screen depth",
  h1: "Coding Patterns",
  search: "sliding window, BFS, memoisation…",
  intro: [
    "<b>Read the seven lessons in order.</b> Most problems are phrased over one example: a list of bank transactions with an account, an amount and a time. About 10 minutes each.",
    "<b>After each lesson, practise its cards</b>, then solve one problem of that pattern from the tracker with a timer: 15 minutes Easy, 25 Medium.",
    "<b>Short of time?</b> Lessons 1 (how the round runs), 2 (hashing) and 3 (two pointers and windows) cover most Easy and Medium screens."
  ],
  more: [
    {h: "How coding is asked", items: [
      "<b>Online test:</b> one or two problems, 20 to 45 minutes each, hidden test cases. Edge cases decide the score.",
      "<b>Live round:</b> the interviewer watches you clarify, choose an approach, code, and test. Talking matters as much as the code.",
      "<b>Implementation problems:</b> no clever algorithm, just rules applied exactly in the right order (validate this input, simulate this machine). Common in bank screens."
    ]},
    {h: "What is scored", items: [
      "Clarifying the problem and the edge cases before coding.",
      "Saying the approach and its Big-O before writing it.",
      "Correct, readable code; then testing it yourself on a small case and an edge case."
    ]}
  ],
  desk: {h: "At a desk", p: "Ask your AI assistant: <b>'run my interview-prep diagnostic'</b> or <b>'give me a medium on sliding window'</b> for a live round with follow-ups."}
};

const MODS = [
  {id:"round", name:"How the round runs, and Big-O", short:"Big-O", min:9, sum:"Clarify, approach, code, test. Time and space complexity, the costs of Java's collections."},
  {id:"hash", name:"Arrays and hashing", short:"Hashing", min:10, sum:"Two sum, duplicates, counting, grouping, the missing number, working in place."},
  {id:"pointer", name:"Two pointers, windows and strings", short:"Windows", min:11, sum:"Sorted pairs, palindromes, the sliding window, anagrams, longest common prefix."},
  {id:"struct", name:"Stacks, queues, heaps and lists", short:"Structures", min:11, sum:"Matching brackets, monotonic stacks, top k with a heap, reversing and cycles in linked lists."},
  {id:"graph", name:"Trees, graphs and recursion", short:"Graphs", min:12, sum:"Depth-first and breadth-first search, shortest paths, recursion, backtracking."},
  {id:"dp", name:"Dynamic programming and greedy", short:"DP", min:12, sum:"Overlapping subproblems, memoisation, tables, stock profit, coin change, when greedy works."},
  {id:"impl", name:"Implementation problems", short:"Implementation", min:9, sum:"Rules in order, simulation, parsing logs with regular expressions, edge cases, testing yourself."}
];

const LESSONS = {
round: [
 {h:"Four steps, out loud", b:[
  "'Given the day's transactions, return the two that sum to a target amount.' Don't start typing. The scored steps:",
  {ul:["<b>Clarify:</b> can amounts be negative? Can the same transaction be used twice? Always exactly one answer? Empty input? How big is the list?","<b>Approach:</b> say the brute force and its cost, then a better idea and its cost. Agree before coding.","<b>Code:</b> clean names, small helper methods, talk while you write.","<b>Test:</b> walk through a small example by hand, then the edge cases: empty, one element, duplicates, negatives, very large."]},
  "An interviewer would rather see a correct simple solution with a clear explanation than a clever one you can't finish."], w:[]},
 {h:"Big-O", b:[
  "If the list doubles, how much longer does the code take? <b>Big-O</b> describes that growth, ignoring constants. For n transactions:",
  {ul:["<b>O(1):</b> the same however big: reading <code>arr[5]</code>, a HashMap lookup.","<b>O(log n):</b> halving each step: binary search.","<b>O(n):</b> one pass.","<b>O(n log n):</b> sorting.","<b>O(n²):</b> every pair: two nested loops.","<b>O(2ⁿ):</b> every subset: unbounded recursion."]},
  "For n = 100,000, O(n²) is ten billion steps: too slow. O(n log n) is under two million. A rough guide: about 10⁸ simple steps a second.",
  "<b>Space complexity</b> is the same idea for memory: a HashMap of every element is O(n) extra space."], w:["bigo","space"]},
 {h:"What Java's collections cost", b:[
  {ul:["<code>ArrayList</code>: get by index O(1); add at the end O(1) on average; insert or remove in the middle O(n); <code>contains</code> O(n).","<code>HashMap</code> / <code>HashSet</code>: put, get, contains O(1) on average. No order.","<code>TreeMap</code> / <code>TreeSet</code>: O(log n), kept sorted; <code>floorKey</code>, <code>ceilingKey</code>, ranges.","<code>ArrayDeque</code>: add and remove at either end O(1). Use it for stacks and queues, not <code>Stack</code>.","<code>PriorityQueue</code>: add and poll O(log n), peek O(1). A heap."]},
  {ex:"The classic slip: <code>list.contains(x)</code> inside a loop is O(n²). Put the items in a HashSet first."}], w:["amortised"]},
 {h:"Spotting the pattern", b:[
  "Most screen problems are one of a few patterns. Clues in the wording:",
  {ul:["'Find a pair', 'seen before', 'count', 'duplicates': a <b>hash map</b>.","'Sorted array', 'pair from both ends', 'palindrome': <b>two pointers</b>.","'Longest or shortest substring or subarray with...': a <b>sliding window</b>.","'Brackets', 'next greater', 'undo': a <b>stack</b>.","'Top k', 'k largest', 'merge sorted': a <b>heap</b>.","'Grid', 'connected', 'shortest path', 'levels': <b>BFS or DFS</b>.","'All combinations', 'all subsets': <b>backtracking</b>.","'Number of ways', 'minimum cost', 'maximum profit': <b>dynamic programming</b>."]},
  {ex:"How the round is asked: everything above, every time. The trap is coding before clarifying. Senior framing: 'Brute force is O(n²); with a hash map we get O(n) time and O(n) space. Shall I go with that?'"}], w:[]}
],
hash: [
 {h:"Two sum with a map", b:[
  "Two transactions that sum to the target. Brute force: try every pair, O(n²).",
  "Better: walk the list once. For each amount, the partner you need is <code>target - amount</code>. Have you seen it already? A HashMap from amount to position answers in O(1).",
  {code:"int[] twoSum(int[] a, int target) {\n  Map<Integer, Integer> seen = new HashMap<>();\n  for (int i = 0; i &lt; a.length; i++) {\n    Integer j = seen.get(target - a[i]);\n    if (j != null) return new int[]{j, i};\n    seen.put(a[i], i);\n  }\n  return new int[0];\n}"},
  "O(n) time, O(n) space. Check before you put, so one transaction isn't used twice. Trading memory for time with a map is the most common move in coding rounds."], w:["hashmap"]},
 {h:"Seen before, and counting", b:[
  "Duplicate transaction ids? Add each to a HashSet; if <code>add</code> returns false, you've seen it.",
  "How many transactions per account? Count with a map:",
  {code:"Map<String, Integer> count = new HashMap<>();\nfor (Txn t : txns) count.merge(t.account(), 1, Integer::sum);"},
  "Grouping is the same with lists as values: <code>computeIfAbsent(key, k -&gt; new ArrayList&lt;&gt;()).add(t)</code>. With streams: <code>Collectors.groupingBy(Txn::account, Collectors.counting())</code>.",
  "Anagram groups: the key is the word's letters sorted, or a count of each letter. Words with the same key are anagrams."], w:["frequency"]},
 {h:"The missing number", b:[
  "Ids 0 to n, one missing, in an array of n. A HashSet works, with O(n) space. Two O(1)-space tricks:",
  {ul:["<b>Sum:</b> the expected sum is n(n+1)/2; subtract the actual sum. (Watch for overflow: use long.)","<b>XOR:</b> x ^ x = 0, so XOR all indices and all values; everything paired cancels and the missing one is left."]},
  "Interviewers like these because they test whether you see the structure (a known range) before reaching for a map."], w:["xor"]},
 {h:"Working in place", b:[
  "'Move all zero amounts to the end, keeping the others in order, without another array.' Keep a write position; copy each non-zero forward to it; fill the rest with zeros.",
  {code:"int w = 0;\nfor (int x : a) if (x != 0) a[w++] = x;\nwhile (w &lt; a.length) a[w++] = 0;"},
  "O(n) time, O(1) extra space. 'In place' means changing the input itself with constant extra memory. The read and write positions are two pointers moving the same way (lesson 3).",
  {ex:"How hashing is asked: two sum, duplicates, counts, groups, missing number, in-place rearranging. The trap is a nested loop for 'have I seen this'. Senior framing: 'A HashSet makes the lookup O(1), so the whole pass is O(n) time and O(n) space.'"}], w:["inplace"]}
],
pointer: [
 {h:"Two pointers on a sorted array", b:[
  "Two sum again, but the amounts are sorted. Start one pointer at each end. If the pair sums too low, move the left one right (a bigger number); too high, move the right one left. Stop when they meet.",
  {code:"int i = 0, j = a.length - 1;\nwhile (i &lt; j) {\n  int s = a[i] + a[j];\n  if (s == target) return new int[]{i, j};\n  if (s &lt; target) i++; else j--;\n}"},
  "O(n) time and O(1) space, because the order tells you which way to move. That is the <b>two pointers</b> pattern. If the input isn't sorted, sorting first costs O(n log n), still better than O(n²)."], w:["twoptr"]},
 {h:"Palindromes", b:[
  "Is a reference code the same forwards and backwards, ignoring case and anything that isn't a letter or digit? Two pointers from the ends towards the middle:",
  {code:"int i = 0, j = s.length() - 1;\nwhile (i &lt; j) {\n  if (!Character.isLetterOrDigit(s.charAt(i))) { i++; continue; }\n  if (!Character.isLetterOrDigit(s.charAt(j))) { j--; continue; }\n  if (Character.toLowerCase(s.charAt(i)) != Character.toLowerCase(s.charAt(j))) return false;\n  i++; j--;\n}\nreturn true;"},
  "Longest palindromic substring: expand from each centre outwards (each character, and each gap between two), O(n²) and simple."], w:[]},
 {h:"The sliding window", b:[
  "'The longest run of consecutive transactions with total under 1,000' (all amounts positive). Brute force checks every start and end: O(n²).",
  "Keep a window [left, right] and its running total. Grow it by moving right. When the total breaks the rule, shrink it from the left until it's valid again. Track the best length.",
  {code:"int left = 0, sum = 0, best = 0;\nfor (int right = 0; right &lt; a.length; right++) {\n  sum += a[right];\n  while (sum >= 1000) sum -= a[left++];\n  best = Math.max(best, right - left + 1);\n}"},
  "Each element enters and leaves the window at most once: O(n). That is the <b>sliding window</b>. It works when growing the window can only make it 'more' (needs positive amounts here)."], w:["window"]},
 {h:"Windows over strings", b:[
  "'Longest substring with no repeated character': the window holds the characters in a set; when the next one is already in it, shrink from the left until it isn't.",
  "'Does s contain an anagram of p?': a window exactly p's length sliding over s, with a count of each letter. Compare counts as it moves: add the new character, remove the one leaving.",
  "Longest common prefix of several account codes: compare the first code's characters with every other code at the same position; stop at the first mismatch or the end of the shortest. O(total characters).",
  {ex:"How these are asked: sorted pairs, palindromes, longest substring, anagram in a string, common prefix. The trap is a window when amounts can be negative: shrinking no longer helps. Senior framing: 'each element enters and leaves the window once, so it's linear.'"}], w:["anagram"]}
],
struct: [
 {h:"A stack for matching", b:[
  "Is a rule expression's bracketing valid: <code>({[]})</code> yes, <code>([)]</code> no? Push each opening bracket. On a closing one, the top of the stack must be its partner; pop it. At the end the stack must be empty.",
  {code:"Deque<Character> st = new ArrayDeque<>();\nfor (char c : s.toCharArray()) {\n  if (\"([{\".indexOf(c) >= 0) st.push(c);\n  else if (st.isEmpty() || \"([{\".indexOf(st.pop()) != \")]}\".indexOf(c)) return false;\n}\nreturn st.isEmpty();"},
  "A <b>stack</b> is last in, first out. It fits anything nested: brackets, undo, evaluating expressions, walking back up a path."], w:["stack"]},
 {h:"The monotonic stack", b:[
  "'For each day's balance, how many days until a higher balance?' Brute force looks ahead from every day: O(n²).",
  "Keep a stack of days still waiting for a higher balance, with balances decreasing from bottom to top. Each new day pops every waiting day it beats (their answer is now known), then waits itself.",
  "Each day is pushed and popped once: O(n). A stack kept in sorted order like this is a <b>monotonic stack</b>. It solves 'next greater', 'next smaller' and the largest rectangle family."], w:["monostack"]},
 {h:"Queues and heaps", b:[
  "A <b>queue</b> is first in, first out: <code>ArrayDeque</code> with <code>offer</code> and <code>poll</code>. It drives breadth-first search (lesson 5).",
  "'The 10 largest transactions of the day, from millions.' Sorting is O(n log n). Better: a <b>heap</b> of size 10 holding the largest seen so far, smallest on top. For each transaction, if it beats the top, replace the top.",
  {code:"PriorityQueue<Integer> heap = new PriorityQueue<>();  // min-heap\nfor (int x : a) {\n  heap.offer(x);\n  if (heap.size() > k) heap.poll();\n}"},
  "O(n log k), and only k in memory. For the k smallest, use a max-heap: <code>new PriorityQueue&lt;&gt;(Comparator.reverseOrder())</code>. Merging k sorted lists uses a heap of each list's next element."], w:["queue","heap"]},
 {h:"Linked lists", b:[
  "Each node holds a value and a pointer to the next. No index: reaching the 5th means walking 5 steps.",
  "<b>Reverse a list:</b> walk it, turning each pointer back, keeping three references: previous, current, next.",
  {code:"Node prev = null, cur = head;\nwhile (cur != null) {\n  Node next = cur.next;\n  cur.next = prev;\n  prev = cur; cur = next;\n}\nreturn prev;"},
  "<b>Does it loop?</b> Two pointers, one moving one step and one moving two. If there's a cycle, the fast one catches the slow one; if not, it reaches the end. Floyd's tortoise and hare: O(n) time, O(1) space. The same idea finds the middle node in one pass.",
  {ex:"How structures are asked: valid brackets, next greater element, top k, merge sorted lists, reverse a list, detect a cycle. The trap is sorting everything for top k. Senior framing: 'a heap of size k gives O(n log k) and keeps memory at k.'"}], w:["linked","fastslow"]}
],
graph: [
 {h:"Trees and recursion", b:[
  "A <b>tree</b>: each node has children, no loops. A binary tree has at most two children. In a binary search tree, everything left of a node is smaller and everything right is larger.",
  "Most tree problems are recursion: solve for the children, combine at the node. Height of a tree:",
  {code:"int height(Node n) {\n  if (n == null) return 0;            // base case\n  return 1 + Math.max(height(n.left), height(n.right));\n}"},
  "Every recursive method needs a <b>base case</b> that stops it, and each call must move towards it. Recursion uses the call stack: very deep input (a 100,000-long chain) can overflow it, so long paths may need a loop with your own stack."], w:["tree","recursion"]},
 {h:"Graphs: depth first and breadth first", b:[
  "Accounts that sent money to each other form a <b>graph</b>: nodes (accounts) joined by edges (transfers). Store it as a map from each node to its neighbours, an adjacency list.",
  "Two ways to visit everything reachable from one account, both O(nodes + edges), both needing a visited set (graphs, unlike trees, have loops):",
  {ul:["<b>Depth-first search</b> (DFS): follow one path as far as possible, then back up. Recursion or a stack. For: is it connected, find a cycle, count islands in a grid.","<b>Breadth-first search</b> (BFS): visit all neighbours, then theirs, level by level. A queue. For: the fewest steps between two nodes."]},
  {code:"Deque<String> q = new ArrayDeque<>(List.of(start));\nSet<String> seen = new HashSet<>(List.of(start));\nwhile (!q.isEmpty()) {\n  String a = q.poll();\n  for (String b : adj.getOrDefault(a, List.of()))\n    if (seen.add(b)) q.offer(b);\n}"}], w:["graph","dfs","bfs"]},
 {h:"Shortest paths and order", b:[
  "BFS gives the fewest hops when every edge counts the same. When edges have costs (fees on each transfer route), use <b>Dijkstra's algorithm</b>: always expand the cheapest unvisited node next, using a heap. O((V + E) log V). It needs non-negative costs.",
  "'Run these batch jobs, each after the ones it depends on': a <b>topological sort</b>. Count each job's unmet dependencies; start with those at zero; as each finishes, reduce its dependants' counts. If some never reach zero, there's a cycle and no valid order.",
  "Grids are graphs: each cell's neighbours are up, down, left and right."], w:["dijkstra","topo"]},
 {h:"Backtracking", b:[
  "'Every combination of transactions that sums to exactly 500.' Build a choice step by step: take this one or not, then recurse on the rest; when the sum is reached, record it; when it can't work any more, undo the last choice and try the next. That is <b>backtracking</b>.",
  {code:"void go(int i, int left, List<Integer> pick) {\n  if (left == 0) { out.add(new ArrayList<>(pick)); return; }\n  if (i == a.length || left &lt; 0) return;\n  pick.add(a[i]); go(i + 1, left - a[i], pick);   // take\n  pick.remove(pick.size() - 1); go(i + 1, left, pick); // skip\n}"},
  "It explores up to every subset, O(2ⁿ), so it suits small inputs: permutations, combinations, subsets, puzzles. Pruning (stopping early when the sum is already over) is what makes it fast enough.",
  {ex:"How graphs are asked: tree height or traversal, islands in a grid, shortest path, course or job order, all combinations. The trap is forgetting the visited set and looping forever. Senior framing: 'BFS for fewest steps, Dijkstra when steps have costs, both O(V + E) plus the heap.'"}], w:["backtrack"]}
],
dp: [
 {h:"The same subproblem, again and again", b:[
  "'In how many ways can a customer pay 10 using notes of 1 and 2, in order?' To pay 10, the last note was a 1 (ways to pay 9) or a 2 (ways to pay 8). So ways(10) = ways(9) + ways(8).",
  "Written as plain recursion, ways(8) is computed inside ways(10) and again inside ways(9), and so on: exponential. But there are only 11 different questions (0 to 10). Store each answer the first time and reuse it.",
  "That is <b>dynamic programming</b>: a problem built from smaller versions of itself, where the same smaller versions recur. Storing answers in a map or array during recursion is <b>memoisation</b>."], w:["dp","memo"]},
 {h:"Bottom up: the table", b:[
  "Instead of recursing from the top, fill a table from the smallest case up:",
  {code:"long[] ways = new long[n + 1];\nways[0] = 1;\nfor (int i = 1; i &lt;= n; i++) {\n  ways[i] = ways[i - 1] + (i >= 2 ? ways[i - 2] : 0);\n}"},
  "O(n) time. Each entry only needs the two before it, so two variables would do: O(1) space.",
  "The recipe for any DP problem: what does one entry mean ('ways to pay i'); how is it built from smaller entries; what are the starting values; in what order to fill."], w:["tabulation"]},
 {h:"Coin change and the subsequence", b:[
  "<b>Fewest notes to pay an amount</b>, with notes {1, 5, 6} and amount 10: <code>best[i] = 1 + min(best[i - c])</code> over every note c that fits. O(amount × notes).",
  "<b>Longest increasing run of balances, not necessarily consecutive</b> (longest increasing subsequence): <code>len[i]</code> = 1 + the longest <code>len[j]</code> for earlier j with a smaller value. O(n²); a clever version with binary search is O(n log n).",
  "<b>Knapsack</b> (choose items under a weight limit for the most value) is the parent of many of these: a table over items and remaining capacity."], w:["lis"]},
 {h:"When greedy is enough", b:[
  "Some problems don't need a table: taking the best choice at each step is provably right. That is a <b>greedy</b> algorithm.",
  "<b>Best time to buy and sell once</b> from a list of daily prices: walk the days keeping the lowest price so far; at each day, the best profit is today minus that lowest. O(n), O(1).",
  {code:"int min = Integer.MAX_VALUE, best = 0;\nfor (int p : prices) { min = Math.min(min, p); best = Math.max(best, p - min); }"},
  "Greedy can be wrong. With notes {1, 5, 6} and amount 10, greedy takes 6 then four 1s (5 notes); the best is 5 + 5 (2 notes). If you can't argue why greedy works, use DP.",
  {ex:"How DP is asked: number of ways, fewest coins, longest subsequence, stock profit. The trap is plain recursion with no memo. Senior framing: 'the state is ways to pay i, built from i minus each coin; memoised it's O(amount × coins).'"}], w:["greedy"]}
],
impl: [
 {h:"Rules, in the right order", b:[
  "Many bank screens give a function to write against a list of rules: 'a transfer reference is valid if it is 8 to 12 characters, starts with a letter, has no spaces, and doesn't repeat the account number; return the first rule it breaks.' No algorithm is hard. The score is getting every rule exactly right, in the stated order.",
  "Write it as a sequence of small checks, one per rule, in the order the problem lists them, each returning as soon as it fails. Name each check after its rule.",
  "Read the statement twice: 'at least' vs 'more than', inclusive ranges, what happens with null or empty input, what exactly to return (a message, a code, a boolean).",
  {ex:"Precedence matters: if a string breaks two rules, the expected answer is usually the first rule in the list. Hidden test cases check exactly that."}], w:["precedence"]},
 {h:"Simulation", b:[
  "'Process these instructions to an ATM in order and report the final state': deposit, withdraw, check balance, with rules for limits and errors.",
  "Model the state as plain fields; process one instruction at a time in a loop; put each rule in one place. Don't optimise early: simulation problems are graded on correctness.",
  "Test with the sample, then an instruction at each limit (exactly the maximum, one over), then an invalid instruction."], w:["simulation"]},
 {h:"Regular expressions on logs", b:[
  "'From these log lines, count failed logins per user.' A <b>regular expression</b> describes a text pattern:",
  {code:"Pattern p = Pattern.compile(\"LOGIN_FAILED user=(\\\\w+)\");\nMatcher m = p.matcher(line);\nif (m.find()) count.merge(m.group(1), 1, Integer::sum);"},
  "Useful pieces: <code>\\d</code> digit, <code>\\w</code> letter, digit or underscore, <code>\\s</code> space, <code>+</code> one or more, <code>*</code> zero or more, <code>?</code> optional, <code>( )</code> capture, <code>^</code> and <code>$</code> start and end. In Java strings each backslash is doubled.",
  "Compile a pattern once, outside the loop. <code>matches()</code> needs the whole string to match; <code>find()</code> looks for it anywhere."], w:["regex"]},
 {h:"Testing your own code", b:[
  "Before saying 'done', run through it yourself. A standard set of edge cases:",
  {ul:["Empty input, null, one element.","Duplicates; all elements the same.","Negative numbers and zero.","The largest values: overflow in int (use long for sums of amounts).","Already sorted, reverse sorted.","For strings: spaces, upper and lower case, characters that aren't letters."]},
  "Trace one small case line by line with the variables' values. Interviewers score this step directly, and it catches most off-by-one errors.",
  {ex:"How implementation is asked: validate input against rules, simulate a machine, parse logs. The trap is reordering the rules or skipping null. Senior framing: 'one check per rule, in the stated order, and I'll test each boundary before I submit.'"}], w:["edgecase"]}
]
};

const GLOSS = [
["bigo","Big-O","Big-O|O\\(n\\)|O\\(1\\)","How running time grows with input size, ignoring constants: O(1), O(log n), O(n), O(n log n), O(n²).","round"],
["space","Space complexity","space complexity","How extra memory grows with input size.","round"],
["amortised","Amortised O(1)","amorti[sz]ed","Usually constant, occasionally slower (an ArrayList resizing), averaging to constant.","round"],
["hashmap","Hash map","hash maps?|HashMap","Key to value lookup in O(1) on average. Trades memory for time.","hash"],
["frequency","Frequency count","frequency counts?|counting","Counting how often each value appears, usually with a map.","hash"],
["xor","XOR","XOR","Bitwise exclusive or: x ^ x = 0 and x ^ 0 = x, so pairs cancel.","hash",true],
["inplace","In place","in place|in-place","Changing the input itself using only constant extra memory.","hash"],
["twoptr","Two pointers","two pointers","Two indexes moving through an array (from both ends, or one behind the other) to avoid nested loops.","pointer"],
["window","Sliding window","sliding windows?","A range that grows on the right and shrinks on the left, keeping a running summary, for O(n) subarray problems.","pointer"],
["anagram","Anagram","anagrams?","Two strings with the same letters in a different order. Compare letter counts or sorted letters.","pointer"],
["stack","Stack","stacks?","Last in, first out. In Java use ArrayDeque's push and pop.","struct"],
["monostack","Monotonic stack","monotonic stacks?","A stack kept in increasing or decreasing order, for 'next greater' style problems in O(n).","struct"],
["queue","Queue","queues?","First in, first out. ArrayDeque's offer and poll. Drives breadth-first search.","struct"],
["heap","Heap","heaps?|PriorityQueue|min-heap|max-heap","A structure that gives the smallest (or largest) element in O(1) and adds or removes in O(log n).","struct"],
["linked","Linked list","linked lists?","Nodes each pointing to the next. No index; insert and remove are cheap once you're at the spot.","struct"],
["fastslow","Fast and slow pointers","fast and slow pointers|tortoise and hare","One pointer moves twice as fast; they meet if there is a cycle. Also finds the middle.","struct"],
["tree","Tree","binary search trees?|binary trees?|trees?","Nodes with children and no loops. In a binary search tree, left is smaller and right is larger.","graph"],
["recursion","Recursion","recursion|recursive|base case","A method calling itself on a smaller input, with a base case that stops it.","graph"],
["graph","Graph","graphs?|adjacency list","Nodes joined by edges. Stored as a map from each node to its neighbours.","graph"],
["dfs","Depth-first search","depth-first search|DFS","Follow one path as far as it goes, then back up. Recursion or a stack.","graph"],
["bfs","Breadth-first search","breadth-first search|BFS","Visit neighbours level by level with a queue. Gives the fewest steps.","graph"],
["dijkstra","Dijkstra's algorithm","Dijkstra","Shortest paths when edges have non-negative costs: always expand the cheapest node next, with a heap.","graph"],
["topo","Topological sort","topological sort","An order where each item comes after everything it depends on. Fails if there is a cycle.","graph"],
["backtrack","Backtracking","backtracking","Building choices step by step, undoing the last one when it can't lead to an answer.","graph"],
["dp","Dynamic programming","dynamic programming|DP","Solving a problem from stored answers to smaller versions of it that recur.","dp"],
["memo","Memoisation","memoi[sz](ation|ed|e)","Storing each subproblem's answer the first time so recursion reuses it.","dp"],
["tabulation","Tabulation","tabulation|bottom up","Filling a table of answers from the smallest case upwards, without recursion.","dp"],
["lis","Longest increasing subsequence","longest increasing subsequence|knapsack","Classic DP problems: the longest rising sequence (not necessarily adjacent); the best value under a weight limit.","dp"],
["greedy","Greedy","greedy","Taking the best choice at each step. Right only when you can argue it is.","dp"],
["precedence","Rule precedence","precedence","The order rules are checked in, which decides the answer when input breaks several.","impl"],
["simulation","Simulation","simulat(e|ion)","Processing steps exactly as described, keeping state, with no clever algorithm.","impl"],
["regex","Regular expression","regular expressions?|regex","A text pattern language: \\d digits, \\w word characters, + one or more, ( ) captures.","impl"],
["edgecase","Edge case","edge cases?|off-by-one","Inputs at the limits (empty, one element, maximum, negative) where bugs hide.","impl"]
];

const CARDS = [
{id:"ro01",m:"round",q:"The four scored steps of a live coding round.",a:["Clarify (inputs, edge cases, size); approach with Big-O, agreed before coding; code while talking; test by hand on a small case and edge cases."]},
{id:"ro02",m:"round",q:"n = 100,000. Is O(n²) acceptable? O(n log n)?",a:["O(n²) is about 10¹⁰ steps: too slow. O(n log n) is under 2 million: fine."]},
{id:"ro03",m:"round",q:"Cost of list.contains(x) inside a loop over n items, and the fix?",a:["O(n²) overall. Put the items in a HashSet first: O(n)."]},
{id:"ro04",m:"round",q:"Which collection for: sorted keys with floor and ceiling lookups?",a:["TreeMap: O(log n), floorKey and ceilingKey."]},
{id:"ro05",m:"round",q:"Which pattern does 'longest substring with...' suggest? 'Top k'? 'Number of ways'?",a:["Sliding window; heap; dynamic programming."]},
{id:"ro06",m:"round",q:"Why ArrayDeque rather than Stack in Java?",a:["Stack is an old synchronised Vector subclass; ArrayDeque is faster and the recommended stack and queue."]},
{id:"ha01",m:"hash",q:"Two sum in O(n): the idea in one sentence.",a:["Walk once; for each value look up target minus it in a map of values seen so far; then add the current value."]},
{id:"ha02",m:"hash",q:"Why check the map before putting the current value in two sum?",a:["So a value isn't paired with itself."]},
{id:"ha03",m:"hash",q:"How do you group words that are anagrams?",a:["Map from a key (the sorted letters, or a 26-letter count) to the list of words with that key."]},
{id:"ha04",m:"hash",q:"Missing number in 0..n with O(1) extra space: two ways.",a:["Expected sum n(n+1)/2 minus actual sum (use long), or XOR all indices and values."]},
{id:"ha05",m:"hash",q:"Move zeros to the end in place, keeping order. Idea and cost?",a:["A write index: copy each non-zero forward, then fill the tail with zeros. O(n) time, O(1) space."]},
{id:"ha06",m:"hash",q:"Count transactions per account in one line of Java.",a:[{code:"count.merge(t.account(), 1, Integer::sum);"},"Or Collectors.groupingBy(Txn::account, Collectors.counting())."]},
{id:"po01",m:"pointer",q:"Two sum on a sorted array in O(1) space.",a:["Pointers at both ends; sum too low, move left right; too high, move right left; stop when found or they meet."]},
{id:"po02",m:"pointer",q:"When does a sliding window work, and when not?",a:["When growing the window only moves the measure one way (e.g. sums of positive numbers). With negatives, shrinking may not help: use prefix sums with a map."]},
{id:"po03",m:"pointer",q:"Longest substring without repeating characters: the idea.",a:["A window with a set (or last-seen index) of characters; on a repeat, move left past the earlier copy; track the best length. O(n)."]},
{id:"po04",m:"pointer",q:"Find whether s contains an anagram of p.",a:["Slide a window of p's length over s with letter counts; add the entering letter, remove the leaving one; compare with p's counts."]},
{id:"po05",m:"pointer",q:"Valid palindrome ignoring case and non-alphanumerics: the approach.",a:["Two pointers from the ends, skipping non-alphanumeric characters, comparing lower-cased characters."]},
{id:"po06",m:"pointer",q:"Longest common prefix of an array of strings.",a:["Compare characters position by position across all strings; stop at the first mismatch or the shortest string's end."]},
{id:"st01",m:"struct",q:"Valid brackets: the algorithm.",a:["Push openers; on a closer, the stack must be non-empty and the top its partner (pop it); at the end the stack must be empty."]},
{id:"st02",m:"struct",q:"Days until a higher balance, in O(n)?",a:["A monotonic stack of waiting days; each new day pops every lower waiting day and records its distance."]},
{id:"st03",m:"struct",q:"The k largest of n numbers: approach and cost.",a:["A min-heap of size k; add each, poll when over k. O(n log k) time, O(k) space."]},
{id:"st04",m:"struct",q:"How do you get a max-heap in Java?",a:["new PriorityQueue<>(Comparator.reverseOrder())."]},
{id:"st05",m:"struct",q:"Reverse a singly linked list: the three references.",a:["prev, cur, next: save next, point cur back to prev, advance both."]},
{id:"st06",m:"struct",q:"Detect a cycle in a linked list in O(1) space.",a:["Fast and slow pointers: fast moves two, slow one; they meet if there is a cycle; fast hits null if not."]},
{id:"gr01",m:"graph",q:"DFS vs BFS: data structure and typical use for each.",a:["DFS: recursion or stack; connectivity, cycles, islands. BFS: queue; fewest steps between two nodes."]},
{id:"gr02",m:"graph",q:"Why do graph searches need a visited set when tree searches often don't?",a:["Graphs have cycles; without it you revisit nodes forever."]},
{id:"gr03",m:"graph",q:"Fewest hops vs cheapest route: which algorithm for each?",a:["Fewest hops: BFS. Cheapest with non-negative costs: Dijkstra with a heap."]},
{id:"gr04",m:"graph",q:"Order jobs by their dependencies. Algorithm and how you detect a cycle.",a:["Topological sort: start with zero-dependency jobs, reduce counts as each finishes. If some never reach zero, there is a cycle."]},
{id:"gr05",m:"graph",q:"Height of a binary tree, recursively.",a:[{code:"int h(Node n) { return n == null ? 0 : 1 + Math.max(h(n.left), h(n.right)); }"}]},
{id:"gr06",m:"graph",q:"What makes backtracking fast enough, and what inputs suit it?",a:["Pruning: stop a branch as soon as it can't succeed. Small inputs: it can explore every subset, O(2ⁿ)."]},
{id:"gr07",m:"graph",q:"Count islands of 1s in a grid.",a:["For each unvisited 1, count one island and DFS or BFS to mark all connected 1s visited. O(rows × columns)."]},
{id:"dp01",m:"dp",q:"Two signs a problem is dynamic programming.",a:["It's built from smaller versions of itself, and the same smaller versions recur ('number of ways', 'minimum cost')."]},
{id:"dp02",m:"dp",q:"Memoisation vs tabulation?",a:["Memoisation: recursion that stores answers on the way. Tabulation: fill a table bottom up with loops."]},
{id:"dp03",m:"dp",q:"Ways to climb n steps taking 1 or 2 at a time.",a:["ways[i] = ways[i-1] + ways[i-2], ways[0] = 1. O(n) time, O(1) space with two variables."]},
{id:"dp04",m:"dp",q:"Fewest coins for an amount: the recurrence.",a:["best[i] = 1 + min(best[i - c]) over coins c ≤ i; best[0] = 0. O(amount × coins)."]},
{id:"dp05",m:"dp",q:"Best profit from one buy and one sell.",a:["Track the minimum price so far; best = max(best, price - min). O(n), O(1)."]},
{id:"dp06",m:"dp",q:"Show greedy failing on coin change.",a:["Coins {1, 5, 6}, amount 10: greedy gives 6+1+1+1+1 (5 coins); best is 5+5 (2)."]},
{id:"dp07",m:"dp",q:"Four questions that define any DP solution.",a:["What one entry means; how it's built from smaller entries; the base values; the order to fill."]},
{id:"im01",m:"impl",q:"Input breaks rules 2 and 4. Which do you report?",a:["Usually the first in the stated order (rule 2). Check the statement; hidden tests check precedence."]},
{id:"im02",m:"impl",q:"How should a rule-validation function be structured?",a:["One small check per rule, in the stated order, returning on the first failure; null and empty handled first."]},
{id:"im03",m:"impl",q:"matches() vs find() on a Java Matcher?",a:["matches() needs the whole string to match; find() looks for the pattern anywhere."]},
{id:"im04",m:"impl",q:"Why compile a regex Pattern outside the loop?",a:["Compiling is costly; doing it per line wastes time. Compile once, reuse the Pattern."]},
{id:"im05",m:"impl",q:"Six edge cases to test before submitting.",a:["Empty or null; one element; duplicates; negatives and zero; maximum values (overflow, use long); already sorted or reversed."]},
{id:"im06",m:"impl",q:"Summing many transaction amounts in Java: what can go wrong?",a:["int overflow past about 2.1 billion. Use long (or BigDecimal for money with decimals)."]}
];
