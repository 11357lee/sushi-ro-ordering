import SwiftUI

struct OrdersBoardView: View {
    @EnvironmentObject private var session: AdminSession
    @State private var showSettings = false
    @State private var showSoldOut = false

    private let waitingOptions = [15, 30, 60, 120]

    private var serviceStatusColor: Color {
        switch session.serviceStatusLabel {
        case "Paused": return .orange
        case "Open": return .green
        default: return .red
        }
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                waitingBar
                Divider()
                if session.orders.isEmpty {
                    VStack(spacing: 8) {
                        Text("No orders on screen")
                            .font(.title3.weight(.semibold))
                        Text("New pickup orders will appear here.")
                            .foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else {
                    ScrollViewReader { proxy in
                        ScrollView {
                            LazyVStack(spacing: 12) {
                                Color.clear
                                    .frame(height: 0)
                                    .id("board-top")
                                ForEach(session.orders) { order in
                                    OrderCardView(order: order, now: session.now) {
                                        session.selectedOrderId = order.id
                                    }
                                }
                            }
                            .padding(16)
                        }
                        .onChange(of: session.boardScrollToken) { _ in
                            withAnimation {
                                proxy.scrollTo("board-top", anchor: .top)
                            }
                        }
                    }
                }
            }
            .background(Color(uiColor: .systemGroupedBackground))
            .navigationTitle("Sushi-Ro Orders")
            .navigationBarTitleDisplayMode(.inline)
            .navigationBarBackButtonHidden(true)
            .toolbar {
                // Only show leading chrome when it has a real label — avoids a
                // dead/empty top-left control on iPad.
                if session.testMode {
                    ToolbarItem(placement: .topBarLeading) {
                        Text("TEST MODE")
                            .font(.caption.bold())
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(Color.orange.opacity(0.25))
                            .clipShape(Capsule())
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    VStack(alignment: .trailing, spacing: 1) {
                        Menu {
                            Button("Sold out items") { showSoldOut = true }
                            Button("Settings") { showSettings = true }
                            Button("Clear orders") {
                                Task { await session.dismissAllOrders() }
                            }
                            Divider()
                            Button("Logout", role: .destructive) { session.logout() }
                        } label: {
                            Text("More")
                                .font(.body.weight(.semibold))
                                .padding(.horizontal, 12)
                                .frame(minHeight: 32)
                        }
                        .accessibilityLabel("More options")
                        Text(session.serviceStatusLabel)
                            .font(.caption.weight(.bold))
                            .foregroundStyle(serviceStatusColor)
                            .padding(.horizontal, 12)
                            .accessibilityLabel("Restaurant \(session.serviceStatusLabel)")
                    }
                }
            }
            .modifier(HideIPadSidebarToggle())
            .sheet(isPresented: $showSoldOut) {
                SoldOutItemsView()
                    .environmentObject(session)
            }
            .sheet(isPresented: $showSettings) {
                SettingsView()
                    .environmentObject(session)
            }
            .overlay {
                if let order = session.selectedOrder {
                    OrderPopupOverlay(order: order)
                        .environmentObject(session)
                        .transition(.opacity)
                        .zIndex(10)
                }
            }
            .animation(.easeInOut(duration: 0.2), value: session.selectedOrderId)
        }
    }

    private var waitingBar: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Waiting")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.secondary)
            HStack(spacing: 10) {
                ForEach(waitingOptions, id: \.self) { minutes in
                    Button {
                        Task { await session.setWaitingMinutes(minutes) }
                    } label: {
                        Text(label(for: minutes))
                            .font(.headline)
                            .frame(minWidth: 72, minHeight: 44)
                            .padding(.horizontal, 8)
                            .background(background(for: minutes))
                            .foregroundStyle(foreground(for: minutes))
                            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }
                    .disabled(!session.restaurantOpen)
                }
                Spacer(minLength: 0)
            }
            if !session.restaurantOpen {
                Text("Waiting controls disabled while closed or paused.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .background(.ultraThinMaterial)
    }

    private func label(for minutes: Int) -> String {
        switch minutes {
        case 15: return "15m"
        case 30: return "30m"
        case 60: return "1h"
        case 120: return "2h"
        default: return "\(minutes)m"
        }
    }

    private func background(for minutes: Int) -> Color {
        guard session.waitingMinutes == minutes else {
            return Color(uiColor: .secondarySystemBackground)
        }
        // Soft same-tone status colors (not bright green/orange/red).
        switch minutes {
        case 15: return AdminColors.waitShort
        case 30: return AdminColors.waitMedium
        default: return AdminColors.waitLong
        }
    }

    private func foreground(for minutes: Int) -> Color {
        session.waitingMinutes == minutes ? .white : .primary
    }
}

/// iPad NavigationStack often injects a sidebar toggle that does nothing in this app.
private struct HideIPadSidebarToggle: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 18.0, *) {
            content.toolbar(removing: .sidebarToggle)
        } else {
            content
        }
    }
}

/// Large centered popup — not full screen, so the board stays visible behind.
struct OrderPopupOverlay: View {
    @EnvironmentObject private var session: AdminSession
    let order: AdminOrder

    var body: some View {
        GeometryReader { geo in
            let width = min(geo.size.width * 0.94, 1000)
            let height = geo.size.height * 0.94

            ZStack {
                Color.black.opacity(0.4)
                    .ignoresSafeArea()
                    .onTapGesture {
                        session.selectedOrderId = nil
                    }

                OrderDetailView(order: order) {
                    session.selectedOrderId = nil
                }
                .environmentObject(session)
                .frame(width: width, height: height)
                .background(Color(uiColor: .systemBackground))
                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                .shadow(color: .black.opacity(0.25), radius: 24, y: 8)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .simultaneousGesture(
                DragGesture(minimumDistance: 0).onChanged { _ in
                    session.notePopupActivity()
                }
            )
            .simultaneousGesture(
                TapGesture().onEnded {
                    session.notePopupActivity()
                }
            )
        }
    }
}

struct OrderCardView: View {
    let order: AdminOrder
    let now: Date
    let onOpen: () -> Void

    var body: some View {
        Button(action: onOpen) {
            HStack(alignment: .top, spacing: 16) {
                VStack(alignment: .leading, spacing: 6) {
                    if order.status == "missed" {
                        badge("Missed — not accepted in 4 minutes", color: .orange)
                    }
                    if order.status == "cancelled", order.statusReason == "Customer cancelled online" {
                        badge("Customer cancelled online", color: .red)
                    }
                    if let acceptCountdown = order.acceptCountdownText(now: now) {
                        badge(
                            "Accept in \(acceptCountdown)",
                            color: (order.acceptSecondsRemaining(now: now) ?? 0) <= 60 ? .red : .orange
                        )
                    }
                    if order.isPending, !order.isASAP {
                        badge("Scheduled — accept when ready", color: .cyan)
                    }

                    Text(order.customerTitle)
                        .font(.title2.bold())
                        .foregroundStyle(.primary)
                    Text("\(AdminFormat.time(order.createdAt)) · \(AdminFormat.phoneDisplay(order.customer?.phone)) · \(order.status.capitalized)")
                        .font(.body)
                        .foregroundStyle(.secondary)

                    HStack(spacing: 8) {
                        if order.isASAP {
                            Text(order.isAccepted ? "Ready \(AdminFormat.time(order.pickupTime))" : "ASAP pickup")
                                .font(.headline)
                                .foregroundStyle(.orange)
                        } else {
                            Text("Pickup \(AdminFormat.time(order.pickupTime))")
                                .font(.headline)
                                .foregroundStyle(.blue)
                        }
                        if let countdown = order.countdown(now: now) {
                            Text(countdown)
                                .font(.subheadline.bold())
                                .padding(.horizontal, 8)
                                .padding(.vertical, 4)
                                .background(Color.orange.opacity(0.2))
                                .foregroundStyle(Color.orange)
                                .clipShape(Capsule())
                        }
                    }

                    FlexibleChipWrap(items: order.extras, compact: true)
                }

                Spacer(minLength: 8)

                VStack(alignment: .trailing, spacing: 6) {
                    Text(AdminFormat.money(totalWithTax))
                        .font(.title2.bold())
                        .foregroundStyle(.primary)
                    Text("Tax \(AdminFormat.money(order.tax))")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                    Text(
                        order.isPending
                            ? "Review (\(order.itemCount))"
                            : "Menu (\(order.itemCount))"
                    )
                    .font(.headline)
                    .frame(minWidth: 120, minHeight: 44)
                    .padding(.horizontal, 12)
                    .background(AdminColors.reviewFill)
                    .foregroundStyle(AdminColors.reviewText)
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                }
            }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color(uiColor: .systemBackground))
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .stroke(borderColor, lineWidth: 2)
            )
        }
        .buttonStyle(.plain)
    }

    /// Total including tax (falls back to subtotal + tax if needed).
    private var totalWithTax: Double {
        if let total = order.total { return total }
        return (order.subtotal ?? 0) + (order.tax ?? 0)
    }

    private var borderColor: Color {
        if order.status == "cancelled" || order.status == "rejected" || order.status == "missed" {
            return .red
        }
        if order.isPending { return .orange }
        return Color(uiColor: .separator)
    }

    private func badge(_ text: String, color: Color) -> some View {
        Text(text)
            .font(.caption.bold())
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .background(color.opacity(0.15))
            .foregroundStyle(color)
            .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
    }
}

struct FlexibleChipWrap: View {
    let items: [String]
    var compact: Bool = false

    var body: some View {
        HStack(spacing: compact ? 6 : 8) {
            ForEach(items, id: \.self) { item in
                Text(item)
                    .font(compact ? .caption.weight(.medium) : .subheadline.weight(.medium))
                    .lineLimit(1)
                    .fixedSize(horizontal: true, vertical: false)
                    .padding(.horizontal, compact ? 8 : 10)
                    .padding(.vertical, compact ? 4 : 6)
                    .background(AdminColors.chipFill)
                    .foregroundStyle(AdminColors.chipText)
                    .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
            }
        }
    }
}
