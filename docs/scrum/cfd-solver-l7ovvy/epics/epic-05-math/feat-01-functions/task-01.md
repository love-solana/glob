# impl fibo

## Spec

Fibonacci sequence, defined by:

- F(0) = 0, F(1) = 1
- F(n) = F(n-1) + F(n-2) for n >= 2

Two functions, both taking a non-negative integer `n` and returning the exact integer F(n):

- `fib(n)`: iterative, O(n) additions.
- `fib_fast(n)`: fast doubling, O(log n) multiplications, using
  - F(2k) = F(k) * (2*F(k+1) - F(k))
  - F(2k+1) = F(k)^2 + F(k+1)^2

Invalid input: a negative `n` raises `ValueError`; a non-int (including `bool`) raises `TypeError`.

## Implementation notes

- File: `fibo.py` (tests in `test_fibo.py`).
- Python arbitrary-precision integers are used, so there is no overflow.
- The recursion depth of `fib_fast` is about log2(n), so it is safe for very large n.
- Naive recursion was deliberately avoided (exponential time).

## Acceptance criteria

- [x] F(0..12) matches the known sequence 0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144
- [x] F(100) = 354224848179261915075
- [x] `fib` and `fib_fast` agree for every n in 0..499
- [x] F(n) = F(n-1) + F(n-2) holds for n in 2..299
- [x] Negative and non-int inputs raise the documented errors
- [x] 8/8 pytest tests pass

## Benchmark

Best of a few runs, single thread, one machine (relative numbers matter, not absolutes):

| n       | iterative `fib` | `fib_fast` |
|---------|-----------------|------------|
| 10      | 0.001 ms        | 0.001 ms   |
| 1,000   | 0.027 ms        | 0.003 ms   |
| 100,000 | 66.5 ms         | 1.24 ms    |

`fib_fast` is about 9x faster at n=1,000 and about 53x faster at n=100,000.
