# CP Calc

Công cụ cho competitive programming, song ngữ Việt / Anh (nút VI | EN ở góc phải). Có giao diện sáng và giao diện tối theo bảng màu GitHub Dark của VS Code (nút ☀ / ☾ / màn hình ở góc phải; chọn "màn hình" là theo hệ thống).

| Phần | Cần gì để chạy |
|---|---|
| **Calculator** | Chỉ cần mở `index.html` bằng trình duyệt, không cần mạng |
| **An toàn** | Như trên |
| **Stress test & Benchmark** | Python 3 và g++ hoặc clang++, chạy kèm `runner.py` |

## Mở nhanh

- Chỉ dùng Calculator và An toàn: bấm đúp `index.html`.
- Dùng cả Stress test (Windows): bấm đúp `start-runner.bat`. Trình duyệt tự mở `http://127.0.0.1:8765/#stress`.
- Linux / macOS: chạy lệnh dưới đây trong thư mục `cp-calc`.

```bash
python3 runner.py
```

Tuỳ chọn: `--port 9000` để đổi cổng, `--no-browser` để không tự mở trình duyệt.

## Phần 1: Calculator

- **Máy tính**: mỗi dòng một phép tính, đặt biến `n = 2e5`, số nguyên lớn tính chính xác. `log` là log cơ số 2 (quy ước CP), `ln` là log tự nhiên.
  Hàm có sẵn: `C P fact ! gcd lcm sqrt isqrt d sigma phi totient isprime primepi maxdiv H sumfloor sumsigma catalan fib partitions bell S1 S2 ackinv alpha…` (`phi`/`totient` là phi Euler, `ackinv`/`alpha` là nghịch đảo Ackermann α(n) ≤ 4).
- **Độ phức tạp**: ước lượng thời gian theo Time limit và tốc độ máy chấm (thanh "Máy chấm"), kết luận 🟢 An toàn / 🟡 Sát TL / 🔴 TLE. Có 16 mẫu dựng sẵn, tính ngược n tối đa, bảng so sánh.
- **Tổng & vòng lặp**: harmonic sum, Σ⌊n/i⌋ chính xác (n ≤ 1e14), Σ n/p, tổng tự định nghĩa, đếm vòng lặp lồng nhau (tự suy ra công thức đa thức).
- **Truy hồi & tích phân**: định lý thợ (có trường hợp log mở rộng), Akra–Bazzi, tính trực tiếp T(N), tích phân số.
- **Số học**:
  - **Ước lượng nhanh** cho một N: số ước lớn nhất, số ước trung bình, max ω và Ω, số squarefree; π(N) (chính xác đến 1e11 và tại mọi 10^k ≤ 1e18, ngoài ra ≈ li(N) kèm chặn Dusart); số nguyên tố liền trước / kế tiếp N; số nguyên tố thứ N.
  - Phân tích thừa số (Pollard-rho, đến 1e30), d / σ / φ, số ước lớn nhất ≤ N (đến 1e24, bảng 1e1…1e18 kèm π), Σd(i), Σσ(i).
  - **Phân tích một số**: phân tích, d / σ / φ, ω và Ω, ước nguyên tố nhỏ nhất và lớn nhất, rad(n), có phải squarefree / lũy thừa đúng không, danh sách mọi ước (khi ≤ 5000 ước), nút chép.
  - **Phân tích nhiều số**: dán một danh sách (viết được biểu thức như `2^61-1`), ra bảng phân tích, d(n), ω.
  - Hàm mới: `factor nextprime prevprime nthprime maxomega omega bigomega spf lpf`.
- **Tổ hợp**: giá trị chính xác, và bảng kiểm tra vét cạn có chạy kịp không.

## Phần 2: An toàn

Kiểm tra tràn số từng bước theo cách C++ tính (int, unsigned, long long, unsigned long long, __int128, double), bảng giới hạn kiểu, kiểm tra phép mod và ước lượng bộ nhớ.

## Phần 3: Stress test & Benchmark

0. Tab có phần **Hướng dẫn & code mẫu** (stdin, đọc ghi file bằng freopen, sinh test bằng mt19937, checker) và 3 bộ ví dụ: stdin/stdout, đọc ghi file BAI.INP/BAI.OUT, bài nhiều đáp án dùng checker.
1. Nạp các chương trình: **Code cần kiểm tra** (bắt buộc), **Code trâu**, **Sinh test** (bắt buộc), **Checker**. Mỗi chương trình có thể là C++ hoặc Python, nạp bằng mở file, dán code, hoặc kéo thả.
2. Input / output của từng chương trình: mặc định stdin / stdout. Có thể đổi sang file, vd `BAI.INP` / `BAI.OUT`. Output đem đi so được lấy từ đúng nguồn bạn chọn.
3. Trình sinh test là một chương trình bình thường: không nhận tham số, chỉ in một test ra stdout. Muốn đổi giới hạn thì sửa thẳng trong code. Seed `mt19937` theo đồng hồ (`chrono::steady_clock`) để mỗi lần chạy ra test khác. Nếu trình sinh cứ ra cùng một test, trang sẽ cảnh báo.
4. Biên dịch: chọn g++ / clang++ (hoặc nhập đường dẫn), chuẩn C++ (11/14/17/20/23), mức tối ưu, cờ thêm. Lệnh biên dịch sửa được hoàn toàn:
   `{compiler} -std={std} {opt} {flags} {src} -o {exe}`.
   Trên Windows, cờ mặc định có `-Wl,--stack=268435456` (stack 256MB giống Codeforces).
5. So kết quả:
   - **Có checker**: dùng checker kiểu testlib, gọi `checker input output answer` (thứ tự tham số sửa được), mã thoát 0 là đúng.
   - **Không có checker**: so với output của code trâu theo một trong các kiểu: bỏ qua khoảng trắng (mặc định), theo dòng, chính xác từng byte, số thực với sai số ε.
6. Chế độ:
   - **Stress test**: sinh test ngẫu nhiên liên tục, dừng ở test sai đầu tiên, hiện input, output và đáp án, dòng khác nhau đầu tiên.
   - **Benchmark**: chạy N test, đo thời gian CPU và bộ nhớ đỉnh, xuất CSV.
7. Kết quả: AC, WA, TLE, MLE, RE (kèm lý do, vd Stack overflow, Access violation), Lỗi trình sinh, Lỗi code trâu, Lỗi checker.

Test sai và test benchmark được lưu trong `cp-calc/work/saved/`.

### Cách đo

- **Windows**: thời gian CPU lấy từ `GetProcessTimes`. Bộ nhớ là đỉnh commit hoặc working set (`GetProcessMemoryInfo`), nên mảng toàn cục khai báo lớn được tính đủ, giống máy chấm chạy Windows.
- **Linux / macOS**: runner tự biên dịch một chương trình C nhỏ để chạy code và đọc `wait4` rusage (thời gian CPU, `ru_maxrss`). Nhờ vậy số đo không bị cộng bộ nhớ của Python.
- Chương trình chạy quá `max(3 × TL, TL + 2s)` thời gian thực, hoặc dùng quá 1.25 × ML bộ nhớ, sẽ bị dừng.

### Bảo mật

Runner chỉ nghe trên `127.0.0.1`, kiểm tra header Host, và yêu cầu một mã bí mật sinh ngẫu nhiên mỗi lần chạy. Mã này được gắn vào trang do chính runner phục vụ, nên trang web khác không gửi code tới runner được.

## Phần 4: Graph Editor

- **Nhập:** mỗi dòng `u v` hoặc `u v w`, một từ là đỉnh lẻ. Tên đỉnh là chữ hay số đều được. Ô **Số đỉnh n** thêm sẵn các đỉnh 1..n (hoặc 0..n−1). Ô **Label đỉnh** nhận mảng `a[i]`, dùng `_` để bỏ qua một đỉnh. Vẽ trên canvas thì ô text tự cập nhật.
- **Tab:** tạo, đổi tên (bấm đúp), nhân bản, đóng.
- **Công cụ** (phím tắt):
  - Di chuyển `V`, Thêm đỉnh/cạnh `A`, Xoá `D`, Tô màu `C`, In đậm `B`, Ghim đỉnh `P`, Bút vẽ `N`, Tẩy `E`, Căn giữa `F`.
  - Bấm đúp vào đỉnh để đổi tên, bấm đúp vào cạnh để sửa trọng số.
  - Lăn chuột để phóng to, kéo nền để cuộn.
- **Chế độ:**
  - Có hướng, Có trọng số, Multiedge, self loop (bấm cùng một đỉnh hai lần khi thêm cạnh).
  - Lock: tắt lực đẩy, mọi đỉnh đứng yên. Edge physics: đỉnh đẩy cả cạnh. Hai phía: tô màu và xếp hai cột.
- **Giao diện:** bán kính đỉnh, cỡ chữ, viền đỉnh, độ dày cạnh, độ dài cạnh, khoảng cách nhãn trọng số, cỡ bút, độ đậm bút, cỡ tẩy, lực đẩy, độ căng.
- **Thuật toán** (bật một cái mỗi lúc; khi không đủ điều kiện, nút ghi rõ lý do):
  - Thành phần liên thông, SCC, Khớp & cầu, MST (forest).
  - Cặp ghép hai phía (Hopcroft–Karp).
  - Topo sort: có nút Thứ tự khác và Lex nhỏ nhất; tên là số thì so theo giá trị số.
  - Đường đi ngắn nhất một nguồn hoặc nhiều nguồn: cạnh không ghi trọng số (hoặc khi tắt "Có trọng số") được tính là 1. Dijkstra, tự chuyển sang Bellman-Ford khi có cạnh âm, đỉnh bị ảnh hưởng hiện −∞.
  - Khoảng cách mọi cặp (Floyd–Warshall, tối đa 400 đỉnh): hiện ma trận khoảng cách, bấm một ô để xem đường đi trên canvas, có nút chép ma trận. Cạnh không có trọng số tính là 1, ô −∞ là cặp đi qua được chu trình âm.
  - Chu trình âm.
- **Xuất:** chép danh sách cạnh (có hoặc không kèm dòng `n m`), tải ảnh PNG.
- **Nối với Stress test:** nút **Mở dạng đồ thị** ở mỗi test. Dòng đầu `n m` (hoặc `n`) của file test được đổi thành ô Số đỉnh, và chỉ m dòng cạnh được lấy vào.

## Phần 5: DP Check

### Sinh test bằng mô tả định dạng
Phía trên `---` là bố cục input, phía dưới là phạm vi của từng biến:
```
n k
a[n]
q * (l r)
---
n: 4..30
k: 1..n
a: -20..20 distinct
q: 1..5
l: 1..n
r: l..n
```
- **Bố cục:** `n k` là một dòng các biến đơn, `a[n]` là một dòng n số, `g[n][m]` là ma trận, `q * (l r)` là q dòng.
- **Phạm vi:** `tên: thấp..cao`. Cận là biểu thức theo các biến sinh trước và không chứa dấu cách.
- **Tuỳ chọn:** `distinct sorted desc nonzero perm edge` (`edge` hay chọn giá trị biên) và `string len n alpha "ab"`.
- Có nút **Sinh thử 1 test**. Seed cố định nên chạy lại ra đúng test cũ.
- Có thể dùng **code sinh test** (qua runner) thay cho mô tả. Khi đó phần bố cục được dùng để đọc test.

### DnC optimization
Với `dp[k][i] = min(dp[k−1][j] + cost(j+1, i))`, mỗi test được kiểm 3 thứ:
1. Bất đẳng thức tứ giác.
2. opt đơn điệu (dựa trên DP vét cạn).
3. DnC ra cùng kết quả với DP vét cạn.

Hàm cost nhập bằng một trong hai cách:
- **Công thức:** dùng `l r len`, các mảng `a[i]` và các hàm trên đoạn `sum min max distinct xor gcd inv cnt`.
- **Code C++:** viết `init()` để đọc test và `long long cost(int l, int r)`. Cần runner.

Chọn được bài min hoặc max, chỉ số mảng từ 1 hoặc 0. Có 6 mẫu cost, trong đó có mẫu dùng được và mẫu không dùng được.

### Alien trick
Code vét cạn (C++ hoặc Python) in ra f(0) … f(K). Công cụ kiểm tra f lồi (bài min) hoặc lõm (bài max) trên các test sinh ra. Khi sai, hiện bảng f(k), Δ(k) và biểu đồ. Có 2 mẫu:
- **NOI 2019 Feast:** chọn đúng k đoạn rời nhau, f lõm.
- **Đoạn con độ dài đúng k:** f không lõm.

## Phần 6: Numerical

Nằm trong tab Calculator, nhóm **Numerical** ở thanh mục bên trái. Chọn chế độ số ở thanh trên cùng:
- **Chính xác:** phân số, không sai số.
- **Số thực.**
- **Modulo M:** mặc định 998244353. Các phép cần chia (Gauss, chia đa thức, Lagrange, Berlekamp–Massey) bắt buộc M nguyên tố.

Các mục:
- **Ma trận & đa thức** (sổ tay đặt biến được):
  - Ma trận: `A = [1 2; 3 4]`, `A + B`, `A * B`, `A^n` (n đến 1e18), `I(n)`, `zeros`, `transpose`, `det`, `inv`.
  - Đa thức đặt tên ẩn tuỳ ý: `P(x) = 3x^2 - 2x + 1`, `Q(t) = …`. Có `+ − *`, `P / Q` (chia hết ra đa thức, không hết ra chuỗi lũy thừa), `P % Q`, `divmod`, `quo`, `rem`, `gcd`, `deriv`, `integ(P)`, `integ(P, a, b)`, `P(5)`, `P(Q)`, `P(A)`.
  - Chuỗi lũy thừa hình thức: `1/(1 - x)`, `(1 - x)^-2`, `(1 - sqrt(1 - 4x))/(2x)` (mặc định 20 hệ số, hiện kèm O(x²⁰)); `series(f, n)`, `coef(f, k)` (tự tính đủ dài), `exp`, `ln`, `sqrt`, `deriv`, `integ`.
  - `roots(P)` cho nghiệm thực và phức kèm bội. Ở chế độ Chính xác, nghiệm hữu tỉ được ghi đúng dạng phân số.
  - Chữ cái chưa định nghĩa được hiểu là ẩn của đa thức, vd `(x+1)^5`.
- **Hệ phương trình tuyến tính:** khử Gauss. Nhập dạng phương trình `2x + 3y - z = 5` hoặc ma trận mở rộng. Kết quả là nghiệm duy nhất, vô nghiệm, hoặc nghiệm tổng quát theo các ẩn tự do (chế độ modulo cho cả số nghiệm). Modulo 2 dùng cho hệ XOR.
- **Nội suy Lagrange:** nhập các điểm (hoặc chỉ các giá trị y). Ra đa thức và P(X) với X đến 1e18.
- **Truy hồi tuyến tính:** Berlekamp–Massey tìm hệ thức ngắn nhất từ các số đầu, rồi tính a(N) với N đến 1e18 (Kitamasa).
- **Bảng sinh / Grundy:** định nghĩa `a(n) = …` với `xor and or mex min max popcount` và các vòng `mexfor(i, lo, hi, biểu thức)`, `xorfor`, `sumfor`. Ra bảng giá trị để tự tìm quy luật. Có mẫu trò bốc, chia đống, và tính XOR Grundy cho nhiều đống.

Tab Calculator cũng có thêm các hàm lượng giác `sin cos tan cot asin acos atan atan2 sinh cosh tanh`, kèm nút chuyển **Rad / Độ** phía trên sổ tay.

## Phần 7: Random
Sinh test ngẫu nhiên, mỗi loại một mục. Ô nhập nhận biểu thức như `2e5`, `1e9+7`, `-10^18`.
- **Dãy số:** n số trong [lo, hi]. Tuỳ chọn: phân biệt, tăng/giảm dần, chỉ chẵn hoặc chỉ lẻ, ngăn cách bằng dấu cách hay xuống dòng.
- **Hoán vị:** ngẫu nhiên, không điểm cố định, một chu trình, tăng dần, giảm dần. Đánh số từ 1 hoặc 0.
- **Chuỗi:** bảng chữ cái có sẵn hoặc tự nhập. Chuỗi thường, palindrome, hoặc mọi ký tự khác nhau.
- **Cây:** ngẫu nhiên đều (Prüfer), cha ngẫu nhiên (nông), sâu, đường thẳng, hình sao, nhị phân đầy đủ, con sâu (caterpillar). In dạng danh sách cạnh hoặc dãy parent, có trọng số tuỳ chọn.
- **DAG:** n đỉnh, m cạnh, không chu trình, không cạnh trùng, tuỳ chọn liên thông yếu.
- **Đồ thị:** n đỉnh, m cạnh. Tuỳ chọn: có hướng, liên thông, khuyên, cạnh trùng, trọng số.
- **Lưới:** lưới ký tự (đặt % ô đặc biệt, ô S và E) hoặc ma trận số.

Dùng chung cho mọi mục:
- Số test T: khi T > 1 thì dòng đầu in T.
- Seed: cùng seed và cùng tuỳ chọn thì ra đúng kết quả cũ. Để trống thì mỗi lần sinh một seed mới, seed đã dùng hiện ở ô kết quả.
- Chép, tải file .txt. Với cây, DAG, đồ thị thì có thêm nút mở thẳng trong Graph Editor.

## Cấu trúc thư mục

```
cp-calc/
  index.html          giao diện
  css/app.css
  js/i18n.js          song ngữ
  js/core.js          bộ phân tích biểu thức, số học, tổ hợp
  js/ui.js            tiện ích giao diện
  js/calc.js          Phần 1
  js/safety.js        Phần 2
  js/stress.js        Phần 3 (giao diện)
  js/graph-algos.js   Phần 4 (thuật toán)
  js/graph.js         Phần 4 (canvas, công cụ)
  js/gen-spec.js      sinh test từ mô tả định dạng
  js/num-core.js      Phần 6 (phân số, modulo, ma trận, đa thức)
  js/num-algos.js     Phần 6 (nghiệm, Gauss, Lagrange, BM, bảng sinh)
  js/numerical.js     Phần 6 (giao diện)
  js/dp-logic.js      Phần 5 (kiểm tra DnC, lồi/lõm)
  js/dp-check.js      Phần 5 (giao diện)
  js/random.js        Phần 7 (sinh test ngẫu nhiên)
  js/app.js           khởi động
  runner.py           Phần 3 (biên dịch, chạy, đo), chỉ dùng thư viện chuẩn
  start-runner.bat    chạy runner trên Windows
```
