import SwiftUI

struct OrderDetailView: View {
    @EnvironmentObject private var session: AdminSession

    let order: AdminOrder
    var onClose: () -> Void = {}

    @State private var prepMinutes: Int
    @State private var customPrepText = ""
    @State private var rejectReason = "Out of items"
    @State private var customReason = ""
    @State private var cancelReason = "Customer cancellation"

    private let primaryPrep = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50]
    private let extendedPrep = [60, 70, 80, 90, 100, 120]
    private let rejectReasons = ["Out of items", "Restaurant too busy", "Custom message"]
    private let cancelReasons = ["Customer cancellation", "Out of items", "Custom message"]

    init(order: AdminOrder, onClose: @escaping () -> Void = {}) {
        self.order = order
        self.onClose = onClose
        _prepMinutes = State(initialValue: 15)
    }

    private var liveOrder: AdminOrder {
        session.orders.first(where: { $0.id == order.id }) ?? order
    }

    private var effectivePrepMinutes: Int {
        if let custom = Int(customPrepText), custom > 0 {
            return custom
        }
        return max(1, prepMinutes)
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                header
                Divider()
                ZStack(alignment: .bottomLeading) {
                    GeometryReader { geo in
                        ScrollView {
                            ZStack(alignment: .topLeading) {
                                // Full popup body backdrop — tap empty area to close
                                Button(action: onClose) {
                                    Color.clear
                                        .frame(
                                            width: geo.size.width,
                                            height: max(geo.size.height, 420)
                                        )
                                        .contentShape(Rectangle())
                                }
                                .buttonStyle(.plain)
                                .accessibilityLabel("Back to orders")

                                VStack(alignment: .leading, spacing: 10) {
                                    if let notes = notesText {
                                        Text(notes)
                                            .font(.body.weight(.semibold))
                                            .foregroundStyle(.red)
                                            .padding(10)
                                            .frame(maxWidth: .infinity, alignment: .leading)
                                            .background(Color.red.opacity(0.1))
                                            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                                    }

                                    if !liveOrder.extras.isEmpty {
                                        FlexibleChipWrap(items: liveOrder.extras, compact: true)
                                    }

                                    ForEach(sortedItems) { item in
                                        itemRow(item)
                                    }

                                    // Extra empty region under items so there is always
                                    // a clear tap target below the last line.
                                    Button(action: onClose) {
                                        Color.clear
                                            .frame(maxWidth: .infinity, minHeight: 200)
                                            .contentShape(Rectangle())
                                    }
                                    .buttonStyle(.plain)
                                    .accessibilityLabel("Back to orders")
                                }
                                .padding(.horizontal, 16)
                                .padding(.top, 12)
                                .padding(.bottom, 56)
                            }
                        }
                    }

                    Button(action: onClose) {
                        Image(systemName: "house.fill")
                            .font(.system(size: 16, weight: .semibold))
                            .foregroundStyle(.primary)
                            .frame(width: 40, height: 40)
                            .background(.ultraThinMaterial)
                            .clipShape(Circle())
                            .overlay(Circle().stroke(Color(uiColor: .separator), lineWidth: 1))
                    }
                    .accessibilityLabel("Back to orders")
                    .padding(.leading, 14)
                    .padding(.bottom, 12)
                }

                if liveOrder.isPending {
                    Divider()
                    pendingActions
                        .padding(.horizontal, 12)
                        .padding(.top, 8)
                        .padding(.bottom, 10)
                        .background(Color(uiColor: .systemBackground))
                }
            }
            .navigationTitle("")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close") { onClose() }
                        .font(.subheadline.weight(.semibold))
                }
                ToolbarItem(placement: .topBarTrailing) {
                    if liveOrder.isAccepted {
                        Menu {
                            Picker("Cancel reason", selection: $cancelReason) {
                                ForEach(cancelReasons, id: \.self) { Text($0).tag($0) }
                            }
                            if cancelReason == "Custom message" {
                                TextField("Cancel message", text: $customReason)
                            }
                            Button("Cancel order", role: .destructive) {
                                Task {
                                    let reason = cancelReason == "Custom message"
                                        ? (customReason.isEmpty ? "Custom message" : customReason)
                                        : cancelReason
                                    await session.cancel(liveOrder, reason: reason)
                                    onClose()
                                }
                            }
                        } label: {
                            Text("Cancel")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.red)
                                .padding(.horizontal, 8)
                                .padding(.vertical, 4)
                                .background(Color.red.opacity(0.12))
                                .clipShape(Capsule())
                        }
                    }
                }
            }
            .onAppear {
                prepMinutes = session.waitingMinutes
                customPrepText = ""
                Task { await session.ensureMenuLoaded() }
            }
        }
    }

    private var sortedItems: [AdminOrderItem] {
        session.sortedOrderItems(liveOrder)
    }

    private var header: some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                Text(liveOrder.customerTitle)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                Text("\(AdminFormat.time(liveOrder.createdAt)) · \(liveOrder.status.capitalized) · \(AdminFormat.phoneDisplay(liveOrder.customer?.phone))")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                if let acceptCountdown = liveOrder.acceptCountdownText(now: session.now) {
                    Text("Accept in \(acceptCountdown)")
                        .font(.caption.bold())
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(
                            ((liveOrder.acceptSecondsRemaining(now: session.now) ?? 0) <= 60
                                ? Color.red
                                : Color.orange
                            ).opacity(0.18)
                        )
                        .foregroundStyle(
                            (liveOrder.acceptSecondsRemaining(now: session.now) ?? 0) <= 60
                                ? Color.red
                                : Color.orange
                        )
                        .clipShape(Capsule())
                } else if let countdown = liveOrder.countdown(now: session.now) {
                    Text(countdown)
                        .font(.caption.bold())
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(Color.orange.opacity(0.2))
                        .foregroundStyle(.orange)
                        .clipShape(Capsule())
                }
            }
            Spacer(minLength: 8)
            VStack(alignment: .trailing, spacing: 2) {
                Text(AdminFormat.money(liveOrder.total ?? liveOrder.subtotal))
                    .font(.headline.bold())
                Text("Sub \(AdminFormat.money(liveOrder.subtotal)) · Tax \(AdminFormat.money(liveOrder.tax))")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 8)
        .background(Color(uiColor: .systemBackground))
    }

    private var notesText: String? {
        let parts = [liveOrder.allergyNotes, liveOrder.specialInstructions].compactMap { value -> String? in
            guard let value, !value.isEmpty else { return nil }
            return value
        }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    private func itemRow(_ item: AdminOrderItem) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Text("\(item.quantity)x")
                    .font(.title3.weight(.bold))
                    .frame(minWidth: 36, alignment: .trailing)
                (
                    Text(item.displayName)
                        .font(.title3.weight(.semibold))
                    + (
                        item.optionSummary.isEmpty
                            ? Text("")
                            : Text(" - \(item.optionSummary)")
                                .font(.title3.weight(.regular))
                                .foregroundColor(AdminColors.optionText)
                    )
                )
                .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 8)
                if item.isGF {
                    Text("GF")
                        .font(.subheadline.bold())
                        .foregroundStyle(.white)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(AdminColors.gfBadge)
                        .clipShape(Capsule())
                }
            }
            if let special = item.specialRequest, !special.isEmpty {
                Text(special)
                    .font(.subheadline)
                    .italic()
                    .foregroundStyle(.red)
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(item.isGF ? AdminColors.gfFill : AdminColors.regularFill)
        .overlay(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .stroke(item.isGF ? AdminColors.gfStroke : Color.clear, lineWidth: 2)
        )
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    }

    private var pendingActions: some View {
        VStack(alignment: .leading, spacing: 6) {
            if liveOrder.isASAP {
                Text("Prep (min)")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.secondary)
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 5), count: 5), spacing: 5) {
                    ForEach(primaryPrep, id: \.self) { minutes in
                        prepButton(minutes)
                    }
                }
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 5), count: 6), spacing: 5) {
                    ForEach(extendedPrep, id: \.self) { minutes in
                        prepButton(minutes, extended: true)
                    }
                }
                TextField("Custom min", text: $customPrepText)
                    .keyboardType(.numberPad)
                    .textFieldStyle(.roundedBorder)
                    .font(.subheadline)
                    .frame(minHeight: 34)
                    .onChange(of: customPrepText) { value in
                        let digits = String(value.filter(\.isNumber).prefix(3))
                        if digits != value { customPrepText = digits }
                        if let n = Int(digits), n > 0 {
                            prepMinutes = n
                        }
                    }
            }

            HStack(spacing: 10) {
                Button {
                    Task { await session.accept(liveOrder, prepMinutes: effectivePrepMinutes) }
                } label: {
                    HStack(spacing: 6) {
                        Text("Accept")
                        if let countdown = liveOrder.acceptCountdownText(now: session.now) {
                            Text(countdown)
                                .font(.subheadline.weight(.heavy).monospacedDigit())
                        }
                    }
                    .font(.subheadline.weight(.bold))
                    .frame(maxWidth: .infinity, minHeight: 40)
                    .background(
                        (liveOrder.acceptSecondsRemaining(now: session.now) ?? 999) <= 60
                            ? Color(red: 0.62, green: 0.55, blue: 0.42)
                            : AdminColors.acceptFill
                    )
                    .foregroundStyle(.white)
                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
                .disabled((liveOrder.acceptSecondsRemaining(now: session.now) ?? 1) <= 0)
                Button {
                    Task {
                        let reason = rejectReason == "Custom message"
                            ? (customReason.isEmpty ? "Custom message" : customReason)
                            : rejectReason
                        await session.reject(liveOrder, reason: reason)
                    }
                } label: {
                    Text("Reject")
                        .font(.subheadline.weight(.bold))
                        .frame(maxWidth: .infinity, minHeight: 40)
                        .background(AdminColors.rejectFill)
                        .foregroundStyle(.white)
                        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
            }

            Picker("Reject reason", selection: $rejectReason) {
                ForEach(rejectReasons, id: \.self) { Text($0).tag($0) }
            }
            .pickerStyle(.menu)
            .font(.caption)
            .frame(minHeight: 32)

            if rejectReason == "Custom message" {
                TextField("Reject message", text: $customReason)
                    .textFieldStyle(.roundedBorder)
                    .font(.subheadline)
                    .frame(minHeight: 34)
            }
        }
    }

    private func prepButton(_ minutes: Int, extended: Bool = false) -> some View {
        Button {
            prepMinutes = minutes
            customPrepText = ""
        } label: {
            Text("\(minutes)")
                .font(.subheadline.weight(.semibold))
                .frame(maxWidth: .infinity, minHeight: 32)
                .background(
                    customPrepText.isEmpty && prepMinutes == minutes
                        ? Color.primary
                        : (extended ? AdminColors.waitMedium.opacity(0.25) : Color(uiColor: .secondarySystemBackground))
                )
                .foregroundStyle(
                    customPrepText.isEmpty && prepMinutes == minutes
                        ? Color(uiColor: .systemBackground)
                        : .primary
                )
                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
        }
    }
}
