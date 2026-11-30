import SwiftUI

/// Quick access sold-out editor opened from the More menu.
struct SoldOutItemsView: View {
    @EnvironmentObject private var session: AdminSession
    @Environment(\.dismiss) private var dismiss

    @State private var expandedCategoryId: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text("Mark items unavailable on the customer menu.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }

                if session.menuGroups().isEmpty {
                    Section {
                        Text("Loading menu…")
                            .foregroundStyle(.secondary)
                    }
                } else {
                    Section {
                        ForEach(session.menuGroups().filter { !$0.section.isGF }, id: \.category.id) { group in
                            soldOutCategory(group)
                        }
                    } header: {
                        Text("Regular menu")
                    }

                    Section {
                        ForEach(session.menuGroups().filter(\.section.isGF), id: \.category.id) { group in
                            soldOutCategory(group)
                        }
                    } header: {
                        Text("Gluten free")
                    }
                }
            }
            .navigationTitle("Sold out items")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                        .frame(minHeight: 44)
                }
            }
            .task {
                await session.ensureMenuLoaded()
            }
        }
    }

    @ViewBuilder
    private func soldOutCategory(
        _ group: (section: MenuSection, category: MenuCategory, items: [MenuItemPayload])
    ) -> some View {
        DisclosureGroup(
            isExpanded: Binding(
                get: { expandedCategoryId == group.category.id },
                set: { expandedCategoryId = $0 ? group.category.id : nil }
            )
        ) {
            FlowSoldOutItems(
                items: group.items,
                soldOutIds: session.soldOutIds,
                isGF: group.section.isGF
            ) { itemId in
                Task { await session.toggleSoldOut(itemId) }
            }
        } label: {
            HStack {
                Text(AdminFormat.displayName(group.category.name))
                    .font(.headline)
                    .foregroundStyle(group.section.isGF ? AdminColors.gfBadge : .primary)
                Spacer()
                let sold = group.items.filter { session.soldOutIds.contains($0.id) }.count
                Text(sold > 0 ? "\(sold) sold out" : "\(group.items.count) items")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            .frame(minHeight: 44)
        }
    }
}

struct FlowSoldOutItems: View {
    let items: [MenuItemPayload]
    let soldOutIds: [String]
    let isGF: Bool
    let onToggle: (String) -> Void

    var body: some View {
        LazyVGrid(
            columns: [GridItem(.adaptive(minimum: 140), spacing: 8, alignment: .leading)],
            alignment: .leading,
            spacing: 8
        ) {
            ForEach(items) { item in
                let soldOut = soldOutIds.contains(item.id)
                Button {
                    onToggle(item.id)
                } label: {
                    Text(
                        AdminFormat.menuItemName(item.name)
                            + (soldOut ? " · Sold out" : "")
                    )
                    .font(.subheadline.weight(.medium))
                    .padding(.horizontal, 12)
                    .padding(.vertical, 10)
                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    .background(chipBackground(soldOut: soldOut))
                    .foregroundStyle(chipForeground(soldOut: soldOut))
                    .overlay(
                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                            .stroke(chipStroke(soldOut: soldOut), lineWidth: 1.5)
                    )
                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.vertical, 6)
    }

    private func chipBackground(soldOut: Bool) -> Color {
        if soldOut {
            return isGF ? AdminColors.gfFill : Color.red.opacity(0.15)
        }
        return isGF ? Color.blue.opacity(0.1) : Color(uiColor: .secondarySystemBackground)
    }

    private func chipForeground(soldOut: Bool) -> Color {
        if soldOut {
            return isGF ? AdminColors.gfBadge : .red
        }
        return isGF ? .blue : .primary
    }

    private func chipStroke(soldOut: Bool) -> Color {
        if soldOut {
            return isGF ? AdminColors.gfStroke : Color.red.opacity(0.5)
        }
        return isGF ? Color.blue.opacity(0.35) : Color.clear
    }
}
