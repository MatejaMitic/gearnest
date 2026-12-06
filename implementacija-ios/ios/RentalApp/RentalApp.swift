import SwiftUI
import PhotosUI
import AVFoundation
import RentalCore

@main
struct RentalApp: App {
    @StateObject private var store = RentalStore()
    var body: some Scene {
        WindowGroup {
            RootView().environmentObject(store).tint(Color(red: 0.20, green: 0.32, blue: 0.05))
                .preferredColorScheme(.light)
                .environment(\.locale, SerbianFormat.locale)
                .environment(\.timeZone, SerbianFormat.zone)
        }
    }
}

struct RootView: View {
    @EnvironmentObject private var store: RentalStore
    @Environment(\.scenePhase) private var phase
    var body: some View {
        Group {
            if store.restoring { ProgressView("Provera sesije…") }
            else if store.api == nil { LoginView() }
            else {
                VStack(spacing: 0) {
                    if let stale = store.stale {
                        VStack(alignment: .leading, spacing: 4) {
                            Label("Podaci nisu ažurni", systemImage: "wifi.exclamationmark").font(.headline)
                            Text(store.serverNow == 0 ? stale : "Poslednja potvrda: " + SerbianFormat.date(store.serverNow))
                            Button("Pokušaj ponovo") { Task { await store.refreshAll() } }
                        }.font(.footnote).padding().frame(maxWidth: .infinity, alignment: .leading)
                          .background(Color.orange.opacity(0.15))
                    }
                    ForEach(store.operationRecoveryResults) { result in
                        HStack(alignment: .top, spacing: 8) {
                            Image(systemName: result.state == .confirmed ? "checkmark.circle.fill" : (result.state == .notRecorded ? "questionmark.circle.fill" : "wifi.exclamationmark"))
                            Text(result.message).font(.footnote).frame(maxWidth: .infinity, alignment: .leading)
                            Button("Sakrij") { store.dismissOperationRecovery(result.id) }.font(.caption)
                        }.padding().frame(maxWidth: .infinity, alignment: .leading)
                         .background(result.state == .confirmed ? Color.green.opacity(0.12) : Color.orange.opacity(0.15))
                    }
                    if store.user != nil, store.serverNow != 0 {
                        MainTabs().id(store.user?.id)
                    } else if store.stale == nil {
                        ProgressView("Učitavanje evidencije…").frame(maxHeight: .infinity)
                    } else {
                        Button("Odjavi se") { Task { await store.signOut() } }.frame(maxHeight: .infinity)
                    }
                }
                .task(id: phase) {
                    guard phase == .active else { return }
                    while !Task.isCancelled {
                        try? await Task.sleep(nanoseconds: 10_000_000_000)
                        guard !Task.isCancelled else { return }
                        if !store.busy { await store.refreshAll() }
                    }
                }
            }
        }
        .alert("Obaveštenje", isPresented: Binding(get: { store.message != nil || store.errorMessage != nil }, set: { if !$0 { store.message = nil; store.errorMessage = nil } })) {
            Button("U redu", role: .cancel) { store.message = nil; store.errorMessage = nil }
        } message: { Text(store.errorMessage ?? store.message ?? "") }
        .overlay { if store.busy { ProgressView().padding(18).background(.regularMaterial, in: RoundedRectangle(cornerRadius: 14)) } }
    }
}

struct MainTabs: View {
    var body: some View {
        TabView {
            NavigationStack { CatalogView() }.tabItem { Label("Katalog", systemImage: "camera") }
            NavigationStack { ReservationsView() }.tabItem { Label("Termini", systemImage: "calendar") }
            NavigationStack { RentalsView() }.tabItem { Label("Iznajmljivanja", systemImage: "timer") }
            NavigationStack { NoticesView() }.tabItem { Label("Obaveštenja", systemImage: "bell") }
            NavigationStack { ProfileView() }.tabItem { Label("Profil", systemImage: "person") }
        }
    }
}

struct LoginView: View {
    @EnvironmentObject private var store: RentalStore
    @State private var username = ""
    @State private var password = ""
    @State private var server = UserDefaults.standard.string(forKey: "rental.api.host") ?? "http://127.0.0.1:8766"
    var body: some View {
        NavigationStack {
            Form {
                Section { Text("Oprema ETF").font(.largeTitle.bold()); Text("Prijavite se svojim nalogom za korisnika.").foregroundStyle(.secondary) }
                Section("Prijava") {
                    TextField("Korisničko ime", text: $username).textInputAutocapitalization(.never).autocorrectionDisabled()
                    SecureField("Lozinka", text: $password)
                }
                Section("Lokalni servis") {
                    TextField("URL servisa", text: $server).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                    Text("Podrazumevano: http://127.0.0.1:8766. Za iPhone unesite računarovu LAN adresu, na primer http://192.168.1.20:8766.").font(.footnote).foregroundStyle(.secondary)
                }
                Button("Prijavi se") { Task { await store.signIn(username: username, password: password, host: server) } }
                    .disabled(username.trimmingCharacters(in: .whitespaces).isEmpty || password.isEmpty)
                    .frame(maxWidth: .infinity, alignment: .center)
            }.navigationTitle("Iznajmljivanje opreme")
        }
    }
}

struct CatalogView: View {
    @EnvironmentObject private var store: RentalStore
    var body: some View {
        List {
            if store.equipment.isEmpty { ContentUnavailableView("Katalog je prazan", systemImage: "camera", description: Text("Oprema će se pojaviti kada servis vrati katalog.")) }
            ForEach(store.equipment) { item in
                NavigationLink { EquipmentDetailView(item: item) } label: { EquipmentRow(item: item) }
            }
        }
        .navigationTitle("Katalog opreme")
        .toolbar { Button { Task { await store.refreshAll() } } label: { Image(systemName: "arrow.clockwise") } }
        .refreshable { await store.refreshAll() }
    }
}

struct EquipmentRow: View {
    let item: Equipment
    var body: some View {
        HStack(spacing: 14) {
            RemotePhoto(id: item.photoId).frame(width: 78, height: 68).clipShape(RoundedRectangle(cornerRadius: 12))
            VStack(alignment: .leading, spacing: 5) {
                Text(item.name).font(.headline)
                Text(item.type).font(.subheadline).foregroundStyle(.secondary)
                Text(statusLabel(item.status)).font(.caption.weight(.semibold)).foregroundStyle(item.status == "ready" ? .green : .orange)
            }
            Spacer()
            Text(SerbianFormat.money(pare: item.rate) + "/h").font(.caption).multilineTextAlignment(.trailing)
        }.padding(.vertical, 4)
    }
}

struct EquipmentDetailView: View {
    @EnvironmentObject private var store: RentalStore
    let item: Equipment
    @State private var calendarData: EquipmentCalendar?
    @State private var calendarError: String?
    @State private var displayed = Date()
    @State private var start = Date().addingTimeInterval(600)
    @State private var end = Date().addingTimeInterval(4200)
    @State private var spanDays = 7
    @State private var quote: Equipment?
    @State private var requestID = UUID()

    private var current: Equipment { store.equipment.first { $0.id == item.id } ?? item }
    private var window: Range<Int> {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = SerbianFormat.zone
        let from = calendar.startOfDay(for: displayed)
        let to = calendar.date(byAdding: .day, value: spanDays, to: from)!
        return Int(from.timeIntervalSince1970)..<Int(to.timeIntervalSince1970)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                RemotePhoto(id: current.photoId).frame(height: 230).clipShape(RoundedRectangle(cornerRadius: 18))
                Text(current.name).font(.largeTitle.bold())
                Text("\(current.type) · \(current.code)").foregroundStyle(.secondary)
                Text(current.description)
                Label("\(SerbianFormat.money(pare: current.rate)) po satu", systemImage: "banknote")
                Label(statusLabel(current.status), systemImage: "checkmark.seal")
                GroupBox("Kalendar dostupnosti") {
                    VStack(alignment: .leading, spacing: 12) {
                        DatePicker("Prikaži od", selection: $displayed, displayedComponents: [.date])
                        Picker("Trajanje perioda", selection: $spanDays) {
                            Text("Dan").tag(1); Text("7 dana").tag(7); Text("30 dana").tag(30)
                        }.pickerStyle(.segmented)
                        if let error = calendarError {
                            Text(error).foregroundStyle(.secondary)
                            Button("Ponovo učitaj kalendar") { Task { await loadCalendar() } }
                        } else if let data = calendarData {
                            if data.status != "ready" || data.overdue {
                                Text(data.overdue ? "Prethodno korišćenje kasni. Novi termini zavise od vraćanja." : statusLabel(data.status))
                                    .font(.headline)
                            } else {
                                AvailabilityTimeline(calendar: data, from: window.lowerBound, to: window.upperBound)
                            }
                            ForEach(data.slots) { slot in
                                Text("\(slot.kind == "active" ? "U upotrebi" : "Rezervisano") · \(SerbianFormat.date(slot.start)) – \(SerbianFormat.date(slot.end))").font(.footnote)
                            }
                        } else { ProgressView("Učitavanje termina…") }
                    }
                }
                GroupBox("Rezervacija") {
                    VStack(alignment: .leading, spacing: 12) {
                        DatePicker("Početak", selection: $start, displayedComponents: [.date, .hourAndMinute])
                        DatePicker("Završetak", selection: $end, displayedComponents: [.date, .hourAndMinute])
                        Button("Rezerviši termin") { quote = current }
                            .buttonStyle(.borderedProminent)
                            .disabled(store.busy || store.stale != nil || calendarData?.status != "ready" || calendarData?.overdue != false)
                    }
                }
                NavigationLink { IssueView(item: current, rentalId: nil) } label: {
                    Label("Prijavi problem", systemImage: "exclamationmark.bubble")
                }
            }.padding()
        }
        .navigationTitle("Detalji opreme")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: "\(window.lowerBound)|\(spanDays)|\(current.version)") { await loadCalendar() }
        .refreshable { await store.refreshAll(); await loadCalendar() }
        .confirmationDialog("Potvrda rezervacije", isPresented: Binding(get: { quote != nil }, set: { if !$0 { quote = nil } }),
                            titleVisibility: .visible, presenting: quote) { shown in
            Button("Potvrdi po \(SerbianFormat.money(pare: shown.rate))/h") {
                guard let data = calendarData else { return }
                Task { await store.reserve(shown, start: start, end: end, calendar: data); await loadCalendar() }
            }
            Button("Odustani", role: .cancel) {}
        } message: { shown in
            Text("\(shown.name) · \(SerbianFormat.date(Int(start.timeIntervalSince1970))) – \(SerbianFormat.date(Int(end.timeIntervalSince1970)))")
        }
    }

    private func loadCalendar() async {
        guard let api = store.api else { return }
        let id = UUID()
        requestID = id
        calendarError = nil; calendarData = nil
        let range = window
        do {
            let data = try await api.calendar(equipmentId: item.id, from: range.lowerBound, to: range.upperBound)
            if !Task.isCancelled, requestID == id { calendarData = data }
        } catch {
            if !Task.isCancelled, requestID == id { calendarError = error.localizedDescription }
        }
    }
}

struct AvailabilityTimeline: View {
    let calendar: EquipmentCalendar
    let from: Int
    let to: Int
    var free: [(Int, Int)] {
        let sorted = calendar.slots.filter { $0.end > from && $0.start < to }.sorted { $0.start < $1.start }
        var cursor = from
        var intervals: [(Int, Int)] = []
        for slot in sorted {
            let left = max(from, slot.start), right = min(to, slot.end)
            if left > cursor { intervals.append((cursor, left)) }
            cursor = max(cursor, right)
        }
        if cursor < to { intervals.append((cursor, to)) }
        return intervals
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Slobodni termini u izabranom periodu").font(.caption.weight(.semibold))
            ForEach(Array(free.enumerated()), id: \.offset) { _, interval in
                HStack(spacing: 8) { Circle().fill(.green).frame(width: 8, height: 8); Text("Slobodno: \(SerbianFormat.date(interval.0)) – \(SerbianFormat.date(interval.1))").font(.caption) }
            }
            if free.isEmpty { Text("Nema slobodnih intervala u prikazanom periodu.").font(.caption).foregroundStyle(.secondary) }
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct ReservationsView: View {
    @EnvironmentObject private var store: RentalStore
    var body: some View {
        List {
            if store.reservations.isEmpty { ContentUnavailableView("Nema rezervacija", systemImage: "calendar", description: Text("Potvrđeni i raniji termini prikazuju se ovde.")) }
            ForEach(store.reservations) { reservation in
                VStack(alignment: .leading, spacing: 8) {
                    Text(reservation.equipmentName).font(.headline)
                    Text("\(SerbianFormat.date(reservation.start)) – \(SerbianFormat.date(reservation.end))")
                    HStack { Text(reservationLabel(reservation.state)); Spacer(); Text(SerbianFormat.money(pare: reservation.rate) + "/h") }
                    if let reason = reservation.reason { Text(reason).font(.footnote).foregroundStyle(.secondary) }
                    if reservation.state == "confirmed" && reservation.overdueBlocked { Label("Preuzimanje čeka prethodno vraćanje", systemImage: "clock.badge.exclamationmark").font(.footnote).foregroundStyle(.orange) }
                    if reservation.state == "confirmed" {
                        Button("Potvrdio/la sam preuzimanje") { Task { await store.pickup(reservation) } }.buttonStyle(.borderedProminent)
                    }
                    if let item = store.equipment.first(where: { $0.id == reservation.equipmentId }) {
                        NavigationLink("Prijavi problem") { IssueView(item: item, rentalId: nil) }.font(.footnote)
                    }
                }.padding(.vertical, 6)
            }
        }.navigationTitle("Moji termini").refreshable { await store.refreshAll() }
    }
}

struct RentalsView: View {
    @EnvironmentObject private var store: RentalStore
    @State private var tick = Date()
    private let timer = Timer.publish(every: 1, on: .main, in: .common).autoconnect()
    var active: [Rental] { store.rentals.filter { $0.endedAt == nil } }
    var history: [Rental] { store.rentals.filter { $0.endedAt != nil }.sorted { ($0.endedAt ?? 0) > ($1.endedAt ?? 0) } }
    var body: some View {
        List {
            Section("Aktivno") {
                if active.isEmpty { Text("Trenutno nemate aktivno iznajmljivanje.").foregroundStyle(.secondary) }
                ForEach(active) { rental in
                    VStack(alignment: .leading, spacing: 9) {
                        Text(rental.equipmentName).font(.headline)
                        Text("Početak: \(SerbianFormat.date(rental.startedAt))")
                        Text("Trajanje: \(duration(for: rental))")
                        Text("Tekući iznos: \(SerbianFormat.money(pare: RentalRules.amount(rateParePerHour: rental.rate, seconds: elapsed(rental))))").font(.title3.bold())
                        if rental.overdue || store.estimatedTime >= rental.end { Label("Termin je prekoračen; obračun se nastavlja.", systemImage: "clock.badge.exclamationmark").foregroundStyle(.orange) }
                        NavigationLink { ReturnView(rental: rental) } label: { Label("Fotografiši i evidentiraj vraćanje", systemImage: "camera.fill") }.buttonStyle(.borderedProminent)
                        if let item = store.equipment.first(where: { $0.id == rental.equipmentId }) {
                            NavigationLink("Prijavi problem") { IssueView(item: item, rentalId: rental.id) }
                        }
                    }.padding(.vertical, 5)
                }
            }
            Section("Istorija") {
                if history.isEmpty { Text("Još nema završenih iznajmljivanja.").foregroundStyle(.secondary) }
                ForEach(history) { rental in
                    NavigationLink { RentalHistoryDetail(rental: rental) } label: {
                        VStack(alignment: .leading) {
                            Text(rental.equipmentName).font(.headline)
                            Text("\(SerbianFormat.date(rental.startedAt)) · \(rental.seconds / 60) min")
                            Text(SerbianFormat.money(pare: rental.amount)).font(.subheadline.weight(.semibold))
                        }
                    }
                }
            }
        }.navigationTitle("Iznajmljivanja")
            .onReceive(timer) { tick = $0 }
            .refreshable { await store.refreshAll() }
    }
    private func elapsed(_ rental: Rental) -> Int {
        _ = tick  // Čitanje povezuje sekundni tajmer sa prikazom.
        let serverEstimate = store.estimatedTime
        return max(0, serverEstimate - rental.startedAt)
    }
    private func duration(for rental: Rental) -> String {
        let seconds = elapsed(rental)
        return String(format: "%02d:%02d:%02d", seconds / 3600, (seconds % 3600) / 60, seconds % 60)
    }
}

struct ReturnView: View {
    @EnvironmentObject private var store: RentalStore
    @Environment(\.dismiss) private var dismiss
    let rental: Rental
    @State private var captured: [Data] = []
    @State private var cameraOpen = false
    @State private var cameraUnavailable: String?
    var body: some View {
        Form {
            Section("Dokaz o vraćanju") {
                Text("Snimite opremu kamerom i pregledajte snimak. Dok servis ne evidentira vraćanje, iznajmljivanje je aktivno i obračun traje.").font(.footnote)
                ForEach(Array(captured.enumerated()), id: \.offset) { index, data in
                    HStack { Image(uiImage: UIImage(data: data) ?? UIImage()).resizable().scaledToFill().frame(width: 72, height: 58).clipped().clipShape(RoundedRectangle(cornerRadius: 8)); Text("Fotografija \(index + 1)"); Spacer(); Button("Ukloni", role: .destructive) { captured.remove(at: index) } }
                }
                Button { Task { await requestCamera() } } label: { Label(captured.isEmpty ? "Otvori kameru" : "Ponovi / dodaj fotografiju", systemImage: "camera") }
                    .disabled(captured.count >= 3 || !UIImagePickerController.isSourceTypeAvailable(.camera))
                if !UIImagePickerController.isSourceTypeAvailable(.camera) { Text("Kamera nije dostupna na ovom uređaju.").foregroundStyle(.red) }
            }
            Section { Button("Potvrdi vraćanje") { Task { await submit() } }.disabled(captured.isEmpty || store.busy) }
        }
        .navigationTitle("Vraćanje opreme")
        .sheet(isPresented: $cameraOpen) { CameraCapture { image in if let image, let data = normalizedJPEG(image) { captured.append(data) } else { cameraUnavailable = "Fotografiju nije moguće sačuvati kao JPEG do 2 MiB. Ponovite snimak." } } }
        .alert("Kamera", isPresented: Binding(get: { cameraUnavailable != nil }, set: { if !$0 { cameraUnavailable = nil } })) { Button("U redu") { cameraUnavailable = nil } } message: { Text(cameraUnavailable ?? "") }
    }
    @MainActor private func requestCamera() async {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: cameraOpen = true
        case .notDetermined:
            if await AVCaptureDevice.requestAccess(for: .video) { cameraOpen = true }
            else { cameraUnavailable = "Dozvola za kameru je odbijena. Uključite je u podešavanjima uređaja. Iznajmljivanje je aktivno i obračun traje." }
        case .denied, .restricted: cameraUnavailable = "Kamera nema dozvolu. Uključite je u podešavanjima uređaja. Iznajmljivanje je aktivno i obračun traje."
        @unknown default: cameraUnavailable = "Kamera nije dostupna. Iznajmljivanje je aktivno i obračun traje."
        }
    }
    private func submit() async {
        let photos = captured.map { PhotoUpload(data: $0) }
        await store.returnRental(rental, photos: photos)
        if store.errorMessage == nil { dismiss() }
    }
}

struct IssueView: View {
    @EnvironmentObject private var store: RentalStore
    @Environment(\.dismiss) private var dismiss
    let item: Equipment
    @State private var rentalId: String?
    init(item: Equipment, rentalId: String?) {
        self.item = item
        _rentalId = State(initialValue: rentalId)
    }
    @State private var description = ""
    @State private var photos: [Data] = []
    @State private var pickerItems: [PhotosPickerItem] = []
    @State private var cameraOpen = false
    @State private var localError: String?
    var body: some View {
        Form {
            Section("Oprema") {
                Text(item.name)
                Picker("Povezano korišćenje", selection: $rentalId) {
                    Text("Bez iznajmljivanja").tag(nil as String?)
                    ForEach(store.rentals.filter { $0.equipmentId == item.id }) { rental in
                        Text("\(SerbianFormat.date(rental.startedAt)) · \(rental.endedAt == nil ? "Aktivno" : "Završeno")")
                            .tag(Optional(rental.id))
                    }
                }
            }
            Section("Opis problema") {
                TextField("Šta ste primetili?", text: $description, axis: .vertical).lineLimit(3...8)
                Text("Do 500 znakova · \(description.count)/500").font(.caption).foregroundStyle(.secondary)
            }
            Section("Fotografije (1–3)") {
                ForEach(Array(photos.enumerated()), id: \.offset) { index, data in
                    HStack { Image(uiImage: UIImage(data: data) ?? UIImage()).resizable().scaledToFill().frame(width: 68, height: 54).clipped().clipShape(RoundedRectangle(cornerRadius: 8)); Text("Fotografija \(index + 1)"); Spacer(); Button("Ukloni", role: .destructive) { photos.remove(at: index) } }
                }
                PhotosPicker(selection: $pickerItems, maxSelectionCount: 3 - photos.count, matching: .images) { Label("Izaberi iz galerije", systemImage: "photo.on.rectangle") }
                    .disabled(photos.count >= 3)
                Button { Task { await requestCamera() } } label: { Label("Snimi fotografiju", systemImage: "camera") }.disabled(photos.count >= 3 || !UIImagePickerController.isSourceTypeAvailable(.camera))
            }
            Section { Button("Pošalji prijavu") { Task { await submit() } }.disabled(store.busy || description.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || photos.isEmpty) }
        }
        .navigationTitle("Prijava problema")
        .onChange(of: pickerItems) { Task { await load(pickerItems) } }
        .sheet(isPresented: $cameraOpen) { CameraCapture { image in append(image) } }
        .alert("Fotografija", isPresented: Binding(get: { localError != nil }, set: { if !$0 { localError = nil } })) { Button("U redu") { localError = nil } } message: { Text(localError ?? "") }
    }
    private func load(_ items: [PhotosPickerItem]) async {
        for item in items {
            guard photos.count < 3 else { break }
            guard let data = try? await item.loadTransferable(type: Data.self), let image = UIImage(data: data) else {
                localError = "Izabranu fotografiju nije moguće pročitati. Izaberite drugu ili snimite novu."
                continue
            }
            if let normalized = normalizedJPEG(image) { photos.append(normalized) }
            else { localError = "Fotografiju nije moguće sačuvati kao JPEG do 2 MiB." }
        }
        pickerItems = []
    }
    private func append(_ image: UIImage?) {
        guard let image else { return }
        guard let data = normalizedJPEG(image) else { localError = "Fotografiju nije moguće sačuvati kao JPEG do 2 MiB."; return }
        if photos.count < 3 { photos.append(data) }
    }
    @MainActor private func requestCamera() async {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: cameraOpen = true
        case .notDetermined:
            if await AVCaptureDevice.requestAccess(for: .video) { cameraOpen = true }
            else { localError = "Dozvola za kameru je odbijena. I dalje možete da izaberete sliku iz galerije." }
        case .denied, .restricted: localError = "Kamera nema dozvolu. Uključite je u podešavanjima ili izaberite fotografiju iz galerije."
        @unknown default: localError = "Kamera nije dostupna. Izaberite fotografiju iz galerije."
        }
    }
    private func submit() async {
        guard let issue = RentalRules.validateIssue(description, photoCount: photos.count) else {
            await store.report(item, rentalId: rentalId, description: description, photos: photos.map { PhotoUpload(data: $0) })
            if store.errorMessage == nil { dismiss() }
            return
        }
        localError = issue
    }
}

struct NoticesView: View {
    @EnvironmentObject private var store: RentalStore
    var body: some View {
        List {
            if store.notices.isEmpty { ContentUnavailableView("Nema obaveštenja", systemImage: "bell", description: Text("Ovde se čuvaju potvrde o preuzimanju i vraćanju.")) }
            ForEach(store.notices) { notice in
                VStack(alignment: .leading, spacing: 6) {
                    Label(notice.kind == "start" ? "Preuzimanje evidentirano" : "Vraćanje evidentirano", systemImage: notice.kind == "start" ? "play.circle" : "checkmark.circle")
                        .font(.headline)
                    Text(notice.equipmentName)
                    Text(SerbianFormat.date(notice.time)).font(.caption).foregroundStyle(.secondary)
                    if let amount = notice.amount { Text("Konačan iznos: \(SerbianFormat.money(pare: amount))").font(.subheadline.weight(.semibold)) }
                }.padding(.vertical, 4)
            }
        }.navigationTitle("Obaveštenja").refreshable { await store.refreshAll() }
    }
}

struct ProfileView: View {
    @EnvironmentObject private var store: RentalStore
    @State private var first = ""; @State private var last = ""; @State private var phone = ""; @State private var email = ""
    @State private var confirmLogout = false
    @State private var oldPassword = ""; @State private var newPassword = ""; @State private var confirmation = ""
    @State private var loadedFor: String?
    var body: some View {
        Form {
            if let user = store.user {
                Section("Nalog") { LabeledContent("Korisničko ime", value: user.username); LabeledContent("Uloga", value: user.role.label) }
            }
            Section("Kontakt podaci") {
                TextField("Ime", text: $first)
                TextField("Prezime", text: $last)
                TextField("Telefon", text: $phone).keyboardType(.phonePad)
                TextField("Email", text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                Button("Sačuvaj profil") { Task { await store.saveProfile(first, last, phone, email) } }
            }
            Section("Promena lozinke") {
                SecureField("Postojeća lozinka", text: $oldPassword)
                SecureField("Nova lozinka (najmanje 8 znakova)", text: $newPassword)
                SecureField("Ponovite novu lozinku", text: $confirmation)
                Button("Promeni lozinku") { Task { await store.changePassword(oldPassword, newPassword, confirmation); oldPassword = ""; newPassword = ""; confirmation = "" } }
            }
            Section("Servis") {
                LabeledContent("Adresa", value: store.host)
                Button("Odjavi se", role: .destructive) { confirmLogout = true }
                    .confirmationDialog("Odjaviti se sa ovog naloga?", isPresented: $confirmLogout, titleVisibility: .visible) {
                        Button("Odjavi se", role: .destructive) { Task { await store.signOut() } }
                        Button("Odustani", role: .cancel) {}
                    }
            }
        }
        .navigationTitle("Moj profil")
        .task(id: store.user?.id) { loadProfile() }
    }
    private func loadProfile() {
        guard let user = store.user, loadedFor != user.id else { return }
        first = user.firstName; last = user.lastName; phone = user.phone; email = user.email; loadedFor = user.id
    }
}

struct RentalHistoryDetail: View {
    @EnvironmentObject private var store: RentalStore
    let rental: Rental
    var body: some View {
        List {
            Section("Obračun") {
                LabeledContent("Oprema", value: rental.equipmentName)
                LabeledContent("Početak", value: SerbianFormat.date(rental.startedAt))
                if let end = rental.endedAt { LabeledContent("Vraćeno", value: SerbianFormat.date(end)) }
                LabeledContent("Trajanje", value: "\(rental.seconds / 3600) h \((rental.seconds % 3600) / 60) min \(rental.seconds % 60) s")
                LabeledContent("Satnica", value: SerbianFormat.money(pare: rental.rate) + "/h")
                LabeledContent("Konačan iznos", value: SerbianFormat.money(pare: rental.amount))
            }
            if let item = store.equipment.first(where: { $0.id == rental.equipmentId }) {
                NavigationLink("Prijavi problem sa ovog iznajmljivanja") {
                    IssueView(item: item, rentalId: rental.id)
                }
            }
            Section("Fotografije pri vraćanju") {
                ForEach(rental.photoIds, id: \.self) { id in RemotePhoto(id: id).frame(height: 220).clipShape(RoundedRectangle(cornerRadius: 12)) }
                if rental.photoIds.isEmpty { Text("Nema fotografija za ovaj zapis.") }
            }
        }.navigationTitle("Detalji istorije")
    }
}

struct RemotePhoto: View {
    @EnvironmentObject private var store: RentalStore
    let id: String?
    @State private var image: UIImage?
    @State private var failed = false
    @State private var attempt = 0
    var body: some View {
        Group {
            if let image { Image(uiImage: image).resizable().scaledToFit() }
            else if failed || id == nil {
                VStack {
                    Image(systemName: "photo")
                    Text("Slika nije dostupna").font(.caption)
                    if id != nil { Button("Ponovi") { attempt += 1 }.font(.caption) }
                }
            } else { ProgressView() }
        }
        .task(id: "\(id ?? "")|\(attempt)") {
            image = nil; failed = false
            guard let id else { failed = true; return }
            do {
                let data = try await store.photo(id)
                guard !Task.isCancelled else { return }
                image = UIImage(data: data); failed = image == nil
            } catch { if !Task.isCancelled { failed = true } }
        }
    }
}

struct CameraCapture: UIViewControllerRepresentable {
    let completion: (UIImage?) -> Void
    func makeCoordinator() -> Coordinator { Coordinator(completion: completion) }
    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.cameraCaptureMode = .photo
        picker.delegate = context.coordinator
        return picker
    }
    func updateUIViewController(_ uiViewController: UIImagePickerController, context: Context) {}
    final class Coordinator: NSObject, UINavigationControllerDelegate, UIImagePickerControllerDelegate {
        let completion: (UIImage?) -> Void
        init(completion: @escaping (UIImage?) -> Void) { self.completion = completion }
        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) { completion(info[.originalImage] as? UIImage); picker.dismiss(animated: true) }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { completion(nil); picker.dismiss(animated: true) }
    }
}

func normalizedJPEG(_ image: UIImage) -> Data? {
    let maxBytes = 2 * 1_024 * 1_024
    let originalPixels = CGSize(width: image.size.width * image.scale, height: image.size.height * image.scale)
    for maxEdge: CGFloat in [1_600, 1_280, 960] {
        let factor = min(1, maxEdge / max(originalPixels.width, originalPixels.height))
        let target = CGSize(width: max(1, (originalPixels.width * factor).rounded()), height: max(1, (originalPixels.height * factor).rounded()))
        let format = UIGraphicsImageRendererFormat.default()
        format.scale = 1
        format.opaque = true
        let normalized = UIGraphicsImageRenderer(size: target, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: target))
        }
        for quality: CGFloat in [0.86, 0.78, 0.70, 0.62, 0.54, 0.46, 0.38, 0.30, 0.24] {
            if let data = normalized.jpegData(compressionQuality: quality), data.count <= maxBytes { return data }
        }
    }
    return nil
}

private func statusLabel(_ status: String) -> String {
    switch status { case "ready": "Ispravna"; case "maintenance": "U održavanju"; case "disabled": "Privremeno isključena"; default: status }
}
private func reservationLabel(_ state: String) -> String {
    switch state { case "confirmed": "Potvrđena"; case "picked": "Preuzeta"; case "completed": "Završena"; case "missed": "Nepreuzeta"; case "unavailable": "Neostvarena zbog nedostupnosti"; case "cancelled": "Otkazana"; default: state }
}
