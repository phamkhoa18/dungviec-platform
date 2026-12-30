/**
 * TỰ ĐỘNG TẠO GOOGLE FORM + GOOGLE SHEET THỰC NGHIỆM NGƯỜI DÙNG (TC2.7 - ĐÚNG VIỆC)
 *
 * Cách chạy (chỉ mất 30 giây):
 * 1. Mở https://script.google.com -> bấm "Dự án mới" (New project).
 * 2. Xóa đoạn mã mặc định trong tệp Code.gs, dán toàn bộ tệp này vào rồi nhấn Ctrl+S (hoặc Cmd+S).
 * 3. Chọn hàm `createDungViecExperimentForm` trên thanh công cụ -> bấm "Chạy" (Run) và cấp quyền Google Forms/Sheets.
 * 4. Nhìn khung "Nhật ký thực thi" (Execution log) bên dưới để lấy ngay:
 *    - LINK GỬI NGƯỜI DÙNG ĐIỀN FORM
 *    - LINK GOOGLE SHEET KẾT QUẢ GỐC
 *    - LINK CHỈNH SỬA FORM
 */
function createDungViecExperimentForm() {
  var LIVE_URL = 'https://dungviec.vincode.xyz';
  var DEMO_URL = 'https://dungviec.vincode.xyz/tai-khoan-demo';
  var SAMPLE_CV_VI =
    'https://raw.githubusercontent.com/phamkhoa18/dungviec-platform/main/dataset_200_cv_pdfs/01_IT_Backend_Software/CV_011_VI_Tran_Hoang_Minh.pdf';
  var SAMPLE_CV_EN =
    'https://raw.githubusercontent.com/phamkhoa18/dungviec-platform/main/dataset_200_cv_pdfs/01_IT_Backend_Software/CV_014_EN_Pham_Gia_Huy.pdf';
  var SAMPLE_CV_MKT =
    'https://raw.githubusercontent.com/phamkhoa18/dungviec-platform/main/dataset_200_cv_pdfs/06_Marketing_TruyenThong_ThietKe/CV_035_VI_Digital_Marketer.pdf';

  var form = FormApp.create(
    'Phiếu Thực nghiệm Người dùng - Website Tuyển dụng AI Đúng Việc (Đề tài 391)'
  );

  form.setDescription(
    'Cảm ơn bạn đã dành khoảng 4 - 5 phút trải nghiệm thực tế và đóng góp ý kiến cho đề tài khóa luận tốt nghiệp:\n' +
      '"Xây dựng website hỗ trợ tuyển dụng ứng dụng trí tuệ nhân tạo trong phân tích CV và đánh giá mức độ phù hợp với vị trí tuyển dụng" (Hệ thống Đúng Việc).\n\n' +
      'Link truy cập hệ thống trực tuyến: ' +
      LIVE_URL +
      '\n' +
      '(Nếu muốn đăng nhập nhanh tài khoản mẫu 1 chạm: ' +
      DEMO_URL +
      ')\n\n' +
      'Cam kết bảo mật: Mọi thông tin của người tham gia đều được mã hóa ẩn danh (U01, U02...) khi tổng hợp vào báo cáo học thuật.'
  );

  form.setCollectEmail(false);
  form.setAllowResponseEdits(false);
  form.setLimitOneResponsePerUser(false);
  try {
    form.setRequireLogin(false);
  } catch (e) {
    // Bỏ qua trên tài khoản Gmail cá nhân vốn mặc định không bắt đăng nhập
  }

  form.setConfirmationMessage(
    'Cảm ơn bạn rất nhiều! Phản hồi thực nghiệm của bạn đã được hệ thống ghi nhận thành công.'
  );

  // =========================================================================
  // PHẦN 1: THÔNG TIN PHÂN NHÓM NGƯỜI DÙNG (ẨN DANH KHI LÊN BÁO CÁO)
  // =========================================================================
  form
    .addTextItem()
    .setTitle('1. Tên viết tắt hoặc biệt danh của bạn (sẽ được mã hóa ẩn danh thành U01, U02... trong báo cáo)')
    .setHelpText('Ví dụ: Minh K., Thảo N., Anh Tuấn Lead...')
    .setRequired(true);

  var groupItem = form.addMultipleChoiceItem();
  groupItem
    .setTitle('2. Bạn thuộc nhóm đối tượng nào dưới đây?')
    .setChoices([
      groupItem.createChoice('Sinh viên năm 3 - 4 (khác lớp / khác ngành) đang tìm thực tập hoặc việc làm'),
      groupItem.createChoice('Sinh viên ngành CNTT đang tìm thực tập hoặc việc làm'),
      groupItem.createChoice('Người đã tốt nghiệp / đang đi làm có nhu cầu tìm việc hoặc cập nhật CV'),
      groupItem.createChoice('Nhân sự tuyển dụng (HR) / Quản lý nhóm (Team Lead) / Chủ doanh nghiệp nhỏ')
    ])
    .setRequired(true);

  var deviceItem = form.addMultipleChoiceItem();
  deviceItem
    .setTitle('3. Thiết bị bạn đang dùng để thao tác thử trên website Đúng Việc?')
    .setChoices([
      deviceItem.createChoice('Máy tính / Laptop'),
      deviceItem.createChoice('Điện thoại di động / Máy tính bảng')
    ])
    .setRequired(true);

  var roundItem = form.addMultipleChoiceItem();
  roundItem
    .setTitle('4. Bạn đang tham gia đợt thử nghiệm nào?')
    .setHelpText('Chọn theo lời nhắn của người gửi phiếu (mặc định lần đầu là Vòng 1).')
    .setChoices([
      roundItem.createChoice('Vòng 1 - Phiên bản trước cải tiến'),
      roundItem.createChoice('Vòng 2 - Phiên bản sau cải tiến giao diện và trải nghiệm')
    ])
    .setRequired(true);

  var roleItem = form.addMultipleChoiceItem();
  roleItem
    .setTitle('5. Vai trò bạn thực hiện kịch bản thử nghiệm hôm nay?')
    .setRequired(true);

  // =========================================================================
  // PHẦN 2A: KỊCH BẢN 4 TÁC VỤ DÀNH CHO VAI TRÒ ỨNG VIÊN (~4 PHÚT)
  // =========================================================================
  var pageCandidate = form
    .addPageBreakItem()
    .setTitle('PHẦN 2A. Kịch bản 4 tác vụ dành cho Ứng viên tìm việc')
    .setHelpText(
      'Bạn hãy mở ' +
        LIVE_URL +
        ' và thực hiện lần lượt 4 tác vụ sau (nhớ để ý tổng thời gian làm từ lúc bắt đầu đến lúc xong):\n\n' +
        '• Tác vụ UV-01 (Đăng ký / Đăng nhập): Vào trang Đăng ký tạo 1 tài khoản Ứng viên mới (hoặc vào ' +
        DEMO_URL +
        ' chọn 1 tài khoản Ứng viên để đăng nhập nhanh).\n' +
        '• Tác vụ UV-02 (Tìm kiếm việc làm): Vào mục "Việc làm", gõ từ khóa hoặc chọn bộ lọc ngành nghề/địa điểm và bấm xem chi tiết 1 tin tuyển dụng.\n' +
        '• Tác vụ UV-03 (Tải tệp CV & Ứng tuyển): Bấm "Ứng tuyển", tải lên 1 file CV PDF/DOCX của bạn rồi gửi đơn.\n' +
        '   (Nếu đang dùng điện thoại chưa lưu sẵn file CV, bạn bấm tải nhanh 1 trong 3 CV PDF mẫu sau để nộp thử:\n' +
        '   - CV IT Tiếng Việt: ' + SAMPLE_CV_VI + '\n' +
        '   - CV IT Tiếng Anh: ' + SAMPLE_CV_EN + '\n' +
        '   - CV Marketing: ' + SAMPLE_CV_MKT + ' )\n' +
        '• Tác vụ UV-04 (Theo dõi đơn & Lịch phỏng vấn): Mở trang quản lý "Ứng viên", kiểm tra trạng thái đơn vừa nộp và xem mục Lịch phỏng vấn / tải file lịch (.ics) nếu có.'
    );

  var taskChoices = [
    'Hoàn thành dễ dàng, không cần hỗ trợ',
    'Hoàn thành nhưng còn lúng túng / phải tìm nút',
    'Không hoàn thành được'
  ];

  var uvTasks = [
    'UV-01. Đăng ký tài khoản Ứng viên mới (hoặc đăng nhập cổng Ứng viên)',
    'UV-02. Tìm kiếm, lọc tin tuyển dụng và mở xem chi tiết mô tả công việc (JD)',
    'UV-03. Tải lên tệp CV (.pdf / .docx) và gửi đơn ứng tuyển thành công',
    'UV-04. Kiểm tra trạng thái đơn đã nộp và xem mục lịch phỏng vấn tại trang Ứng viên'
  ];

  for (var i = 0; i < uvTasks.length; i++) {
    var itemUv = form.addMultipleChoiceItem();
    itemUv
      .setTitle('Kết quả thực hiện tác vụ ' + uvTasks[i])
      .setChoiceValues(taskChoices)
      .setRequired(true);
  }

  var timeValidationUv = FormApp.createTextValidation()
    .setHelpText('Vui lòng chỉ nhập con số tính bằng giây (từ 20 đến 3600). Ví dụ: 3 phút rưỡi thì nhập 210.')
    .requireNumberBetween(20, 3600)
    .build();

  form
    .addTextItem()
    .setTitle('Tổng thời gian bạn hoàn thành xong 4 tác vụ Ứng viên (tính bằng GIÂY)')
    .setHelpText('Ví dụ: 3 phút = 180, 4 phút = 240, 5 phút = 300.')
    .setValidation(timeValidationUv)
    .setRequired(true);

  var errUv = form.addMultipleChoiceItem();
  errUv
    .setTitle('Số lần bạn gặp lỗi nhập liệu, bấm nhầm hoặc bối rối không tìm thấy nút khi làm 4 tác vụ Ứng viên?')
    .setChoiceValues(['0', '1', '2', '3', 'Từ 4 lần trở lên'])
    .setRequired(true);

  // =========================================================================
  // PHẦN 2B: KỊCH BẢN 4 TÁC VỤ DÀNH CHO VAI TRÒ NHÀ TUYỂN DỤNG / HR (~5 PHÚT)
  // =========================================================================
  var pageHr = form
    .addPageBreakItem()
    .setTitle('PHẦN 2B. Kịch bản 4 tác vụ dành cho Nhà tuyển dụng (HR)')
    .setHelpText(
      'Bạn hãy mở ' +
        LIVE_URL +
        ' và thực hiện lần lượt 4 tác vụ sau (nhớ để ý tổng thời gian làm từ lúc bắt đầu đến lúc xong):\n\n' +
        '• Tác vụ HR-01 (Xác thực MST / Đăng nhập cổng HR): Mở trang Đăng ký vai trò Nhà tuyển dụng, thử nhập Mã số thuế doanh nghiệp thật (ví dụ: 0100109106 hoặc 0301444713) để kiểm tra tự động điền tên công ty, hoặc mở ' +
        DEMO_URL +
        ' bấm đăng nhập nhanh tài khoản HR mẫu.\n' +
        '• Tác vụ HR-02 (Quản lý tin tuyển dụng): Vào cổng "Nhà tuyển dụng", kiểm tra danh sách tin đang mở hoặc tạo/chỉnh sửa một tin tuyển dụng kèm thẻ kỹ năng yêu cầu.\n' +
        '• Tác vụ HR-03 (Sàng lọc ứng viên theo điểm AI & xem CV gốc): Mở danh sách ứng viên của một tin tuyển dụng, xem cột điểm phù hợp AI (Fit Score), danh sách kỹ năng khớp/thiếu và bấm mở xem trực tiếp file PDF CV gốc.\n' +
        '• Tác vụ HR-04 (Đổi trạng thái & Đặt lịch phỏng vấn): Chuyển trạng thái 1 hồ sơ tiềm năng sang vòng Phỏng vấn và tạo lịch hẹn phỏng vấn cho ứng viên.'
    );

  var hrTasks = [
    'HR-01. Tra cứu tự động Mã số thuế doanh nghiệp / Đăng nhập vào cổng Nhà tuyển dụng',
    'HR-02. Xem danh sách hoặc tạo/cập nhật tin tuyển dụng kèm kỹ năng yêu cầu',
    'HR-03. Xem bảng xếp hạng điểm AI (kỹ năng khớp/thiếu) và mở xem trực tiếp PDF CV gốc',
    'HR-04. Chuyển trạng thái hồ sơ ứng viên và đặt lịch hẹn phỏng vấn'
  ];

  for (var j = 0; j < hrTasks.length; j++) {
    var itemHr = form.addMultipleChoiceItem();
    itemHr
      .setTitle('Kết quả thực hiện tác vụ ' + hrTasks[j])
      .setChoiceValues(taskChoices)
      .setRequired(true);
  }

  var timeValidationHr = FormApp.createTextValidation()
    .setHelpText('Vui lòng chỉ nhập con số tính bằng giây (từ 20 đến 3600). Ví dụ: 4 phút = 240.')
    .requireNumberBetween(20, 3600)
    .build();

  form
    .addTextItem()
    .setTitle('Tổng thời gian bạn hoàn thành xong 4 tác vụ Nhà tuyển dụng (tính bằng GIÂY)')
    .setHelpText('Ví dụ: 3 phút = 180, 4 phút = 240, 5 phút = 300.')
    .setValidation(timeValidationHr)
    .setRequired(true);

  var errHr = form.addMultipleChoiceItem();
  errHr
    .setTitle('Số lần bạn gặp lỗi nhập liệu, bấm nhầm hoặc bối rối không tìm thấy nút khi làm 4 tác vụ HR?')
    .setChoiceValues(['0', '1', '2', '3', 'Từ 4 lần trở lên'])
    .setRequired(true);

  // =========================================================================
  // PHẦN 3: THANG ĐO KHẢ DỤNG CHUẨN HÓA SUS (10 CÂU) & GÓP Ý CẢI TIẾN
  // =========================================================================
  var pageSus = form
    .addPageBreakItem()
    .setTitle('PHẦN 3. Đánh giá mức độ dễ sử dụng (Thang đo SUS) và Góp ý cải tiến')
    .setHelpText(
      'Vui lòng cho biết mức độ đồng ý của bạn với 10 nhận định chuẩn SUS dưới đây từ 1 (Hoàn toàn không đồng ý) đến 5 (Hoàn toàn đồng ý).\n' +
        'Lưu ý: Các câu lẻ mang chiều tích cực và các câu chẵn mang chiều ngược lại theo đúng chuẩn SUS quốc tế, bạn đọc kỹ từng câu nhé!'
    );

  var susStatements = [
    'SUS-01. Tôi nghĩ rằng mình sẽ muốn sử dụng website Đúng Việc thường xuyên khi có nhu cầu tìm việc hoặc tuyển dụng.',
    'SUS-02. Tôi cảm thấy website Đúng Việc rườm rà và phức tạp một cách không cần thiết.',
    'SUS-03. Tôi cảm thấy website dễ sử dụng và dễ nắm bắt luồng thao tác.',
    'SUS-04. Tôi nghĩ rằng mình cần có người am hiểu kỹ thuật hướng dẫn thì mới sử dụng được website này.',
    'SUS-05. Tôi nhận thấy các chức năng trên website (tìm việc, nộp CV, chấm điểm AI, đặt lịch phỏng vấn) được kết nối với nhau mạch lạc.',
    'SUS-06. Tôi thấy có quá nhiều điểm thiếu nhất quán trên giao diện và luồng xử lý của website.',
    'SUS-07. Tôi tin rằng phần lớn người dùng có thể làm quen và sử dụng được website này rất nhanh.',
    'SUS-08. Tôi cảm thấy lúng túng hoặc bất tiện khi thao tác trên website.',
    'SUS-09. Tôi cảm thấy tự tin khi tự mình thực hiện các tác vụ trên website.',
    'SUS-10. Tôi đã phải tìm hiểu quá nhiều thứ trước khi có thể bắt đầu thao tác được trên website.'
  ];

  for (var k = 0; k < susStatements.length; k++) {
    form
      .addScaleItem()
      .setTitle(susStatements[k])
      .setBounds(1, 5)
      .setLabels('Hoàn toàn không đồng ý', 'Hoàn toàn đồng ý')
      .setRequired(true);
  }

  form
    .addParagraphTextItem()
    .setTitle('Góp ý 1. Trong lúc thao tác, màn hình hoặc bước nào làm bạn thấy bất tiện, khó hiểu hoặc mất thời gian nhất?')
    .setHelpText('Ghi cụ thể giúp mình 1 - 2 điểm thật tế bạn gặp phải (ví dụ: chữ nhỏ trên điện thoại, nút tải CV khó thấy, thông báo chờ AI chấm điểm, bộ lọc...).')
    .setRequired(true);

  form
    .addParagraphTextItem()
    .setTitle('Góp ý 2. Bạn đề xuất chỉnh sửa hoặc bổ sung chi tiết gì để phiên bản kế tiếp dùng thuận tiện hơn?')
    .setRequired(true);

  // =========================================================================
  // CẤU HÌNH ĐIỀU HƯỚNG RẼ NHÁNH GIỮA CÁC TRANG
  // =========================================================================
  roleItem.setChoices([
    roleItem.createChoice(
      'Ứng viên tìm việc (Thực hiện 4 tác vụ Ứng viên - khoảng 4 phút)',
      pageCandidate
    ),
    roleItem.createChoice(
      'Nhà tuyển dụng / HR (Thực hiện 4 tác vụ Tuyển dụng - khoảng 5 phút)',
      pageHr
    )
  ]);

  // Trong Google Forms API: pageHr là ngắt trang nằm cuối PHẦN 2A (Candidate).
  // Gọi pageHr.setGoToPage(pageSus) giúp người dùng Ứng viên sau khi bấm "Tiếp" ở cuối PHẦN 2A
  // sẽ nhảy thẳng sang PHẦN 3 (SUS), không bị lọt vào PHẦN 2B của HR.
  pageHr.setGoToPage(pageSus);

  // =========================================================================
  // TỰ ĐỘNG TẠO VÀ LIÊN KẾT GOOGLE SHEETS LƯU KẾT QUẢ GỐC
  // =========================================================================
  var ss = SpreadsheetApp.create('Ket_Qua_Thuc_Nghiem_Nguoi_Dung_Dung_Viec_TC2_7');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());

  var publishedUrl = form.shortenFormUrl(form.getPublishedUrl());
  var fullPublishedUrl = form.getPublishedUrl();
  var editUrl = form.getEditUrl();
  var sheetUrl = ss.getUrl();

  Logger.log('====================================================');
  Logger.log('TẠO GOOGLE FORM & GOOGLE SHEET THÀNH CÔNG!');
  Logger.log('1. LINK RÚT GỌN GỬI NGƯỜI DÙNG TEST: ' + publishedUrl);
  Logger.log('2. LINK ĐẦY ĐỦ GỬI NGƯỜI DÙNG TEST : ' + fullPublishedUrl);
  Logger.log('3. LINK GOOGLE SHEET KẾT QUẢ GỐC   : ' + sheetUrl);
  Logger.log('4. LINK QUẢN TRỊ CHỈNH SỬA FORM    : ' + editUrl);
  Logger.log('====================================================');
}
