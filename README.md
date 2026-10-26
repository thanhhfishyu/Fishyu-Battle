# Fishyu Battle ✂️🪨📄

Giả lập đại chiến khắc hệ, chạy hoàn toàn tự động trên trình duyệt.

Phe khắc chế chạm vào phe bị khắc sẽ **hấp thụ** đối phương và biến nó thành đồng minh. Trận chỉ kết thúc khi còn **một phe duy nhất**.

## Chế độ

- **Kéo · Búa · Bao**: Kéo ăn Bao, Bao ăn Búa, Búa ăn Kéo.
- **18 hệ Pokémon**: hệ A siêu hiệu quả (×2) lên hệ B thì A hấp thụ B (bảng tương khắc Gen 6+). Bạn có thể chọn bao nhiêu hệ tham chiến tuỳ thích.
  - **Hiệp phụ** (tuỳ chọn): khi không còn cặp hệ nào khắc nhau, trận xét thêm kháng (×0.5) và miễn nhiễm (×0). Hệ nào gây sát thương lên đối phương nhiều hơn chiều ngược lại sẽ thắng.
  - **Đấu tay đôi**: nếu vẫn hoà, hai phe khác nhau chạm nhau thì phe đông quân hơn sẽ nuốt phe ít quân hơn.

## Tính năng

- Chọn phe tham chiến và số unit của **từng phe**.
- Tốc độ di chuyển chậm (giống video gốc), kèm tua nhanh ½× – 8× khi đang đấu.
- **Zoom**: lăn chuột, chụm 2 ngón trên điện thoại, nút + / − / vừa màn hình, nhấp đúp để phóng to. Kéo chuột để di chuyển sân.
- Bấm tên một phe trong bảng quân số để làm nổi bật phe đó.
- Màn kết quả có biểu đồ diễn biến quân số theo thời gian.
- Phím tắt: `Space` tạm dừng, `+`/`-` zoom, `0` vừa màn hình, `R` đấu lại, `Esc` về màn thiết lập.

## Chạy

Không cần cài đặt hay build gì cả. Mở thẳng file `index.html` trong trình duyệt là chạy được.

Muốn đưa lên mạng thì bật **GitHub Pages**: vào *Settings → Pages*, chọn *Deploy from a branch*, nhánh `main`, thư mục `/ (root)`.

## Cấu trúc

```
index.html      giao diện
css/style.css   giao diện
js/data.js      danh sách phe và bảng tương khắc
js/engine.js    mô phỏng: di chuyển, va chạm, hấp thụ, điều kiện thắng
js/view.js      camera (zoom/kéo) và vẽ canvas
js/main.js      màn thiết lập, vòng lặp trận đấu, màn kết quả
```
