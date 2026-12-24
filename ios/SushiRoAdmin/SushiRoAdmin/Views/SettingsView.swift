import SwiftUI

struct SettingsView: View {
    @EnvironmentObject private var session: AdminSession
    @Environment(\.dismiss) private var dismiss

    @State private var closedStart = Date()
    @State private var closedEnd = Date()
    @State private var closedMessage = ""

    var body: some View {
        NavigationStack {
            Form {
                Section("Server") {
                    Text("https://sushi-ro.com")
                        .foregroundStyle(.secondary)
                    Text("Orders load from the live Sushi-Ro site.")
                        .font(.footnote)
                }

                Section("Test mode") {
                    Text("Turn on after hours to place and accept test orders.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                    Button {
                        Task { await session.setTestMode(!session.testMode) }
                    } label: {
                        Text(session.testMode ? "Turn off test mode" : "Turn on test mode")
                            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    }
                }

                Section("Pause service") {
                    Text("Temporarily stop new customer orders.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                    Text(pauseStatusText)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(session.isPauseActive && !session.testMode ? Color.orange : Color.secondary)
                    ForEach(
                        [
                            ("rest_of_day", "Rest of day"),
                            ("30", "30 mins"),
                            ("60", "1 hour"),
                            ("120", "2 hours"),
                            ("clear", "Resume service"),
                        ],
                        id: \.0
                    ) { value, label in
                        Button {
                            Task { await session.pause(value) }
                        } label: {
                            Text(label)
                                .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                        }
                        .buttonStyle(.borderless)
                    }
                }

                Section("Special closed dates") {
                    Text("Add a start and end date (same day = one day closed).")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                    DatePicker("Start", selection: $closedStart, displayedComponents: .date)
                        .frame(minHeight: 44)
                    DatePicker("End", selection: $closedEnd, displayedComponents: .date)
                        .frame(minHeight: 44)
                    TextField("Banner message (optional)", text: $closedMessage)
                        .frame(minHeight: 44)
                    Button {
                        Task {
                            await session.addSpecialClosed(
                                start: closedStart,
                                end: max(closedEnd, closedStart),
                                message: closedMessage
                            )
                            closedMessage = ""
                        }
                    } label: {
                        Text("Add closed period")
                            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    }

                    if session.specialClosedPeriods.isEmpty {
                        Text("No special closed dates.")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(session.specialClosedPeriods) { period in
                            Button(role: .destructive) {
                                Task { await session.removeSpecialClosed(period) }
                            } label: {
                                HStack {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(period.label)
                                        if let message = period.message, !message.isEmpty {
                                            Text(message)
                                                .font(.footnote)
                                                .foregroundStyle(.secondary)
                                        }
                                    }
                                    Spacer()
                                    Text("Remove")
                                        .font(.subheadline.weight(.semibold))
                                }
                                .frame(minHeight: 44)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                        .frame(minHeight: 44)
                }
            }
        }
    }

    private var pauseStatusText: String {
        if session.testMode {
            return "Test mode is on, so pause does not block test orders."
        }
        if session.isPauseActive {
            return "Paused until \(AdminFormat.dateTime(session.pauseUntil))"
        }
        return session.serviceStatusLabel == "Open" ? "Service is open." : "Restaurant is closed."
    }
}
