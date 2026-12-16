import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as Linking from "expo-linking";
import { useAuth } from "@clerk/clerk-expo";
import { SafeAreaView } from "react-native-safe-area-context";
import { a11y, a11yButton, a11yHeader } from "@/lib/accessibility";
import { useTheme } from "@/lib/ThemeContext";
import { fetchAPI, useFetch } from "@/lib/fetch";
import { formatDate } from "@/lib/utils";
import { SupportTicket } from "@/types/type";

const faqItems = [
  {
    id: "faq-1",
    question: "How do I cancel a ride?",
    answer:
      "Open the active ride card and tap Cancel. Fees may apply depending on driver arrival time.",
  },
  {
    id: "faq-2",
    question: "How can I report an item left in a vehicle?",
    answer:
      "Go to Ride History, open that trip, and select Report lost item to contact support faster.",
  },
  {
    id: "faq-3",
    question: "Can I change my destination during a ride?",
    answer:
      "Yes. Use the ride details screen and tap Edit destination. Fare updates are shown instantly.",
  },
];

const PRIORITIES = ["low", "medium", "high"] as const;

const Help = () => {
  const { isDark, useLiquidGlass } = useTheme();
  const { getToken, isLoaded } = useAuth();
  const [query, setQuery] = useState("");
  const [openFaqId, setOpenFaqId] = useState<string | null>(faqItems[0].id);

  const { data: tickets, refetch: refetchTickets } = useFetch<SupportTicket[]>(
    "/(api)/support-tickets",
    getToken,
    isLoaded,
  );

  const [ticketOpen, setTicketOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]>("medium");
  const [submitting, setSubmitting] = useState(false);
  const [openingChat, setOpeningChat] = useState(false);

  const startSupportChat = async () => {
    if (openingChat) return;
    setOpeningChat(true);
    try {
      const token = await getToken();
      const result = await fetchAPI(
        "/(api)/chat",
        { method: "POST", body: JSON.stringify({ is_support: true }) },
        token,
      );
      const conversationId = result?.data?.id;
      if (conversationId) router.push(`/(root)/messages/${conversationId}`);
      else Alert.alert("Error", "Could not open support chat.");
    } catch (e) {
      Alert.alert("Error", (e as Error).message || "Could not open support chat.");
    } finally {
      setOpeningChat(false);
    }
  };

  const submitTicket = async () => {
    if (!subject.trim() || !message.trim()) {
      Alert.alert("Missing details", "Add a subject and describe the issue.");
      return;
    }
    setSubmitting(true);
    try {
      const token = await getToken();
      await fetchAPI(
        "/(api)/support-tickets",
        {
          method: "POST",
          body: JSON.stringify({ subject, message, priority }),
        },
        token,
      );
      setSubject("");
      setMessage("");
      setPriority("medium");
      setTicketOpen(false);
      await refetchTickets();
      Alert.alert("Ticket created", "Our support team will get back to you soon.");
    } catch (e) {
      Alert.alert("Error", (e as Error).message || "Could not create the ticket.");
    } finally {
      setSubmitting(false);
    }
  };

  const filteredFaq = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) return faqItems;

    return faqItems.filter(
      ({ question, answer }) =>
        question.toLowerCase().includes(text) || answer.toLowerCase().includes(text),
    );
  }, [query]);

  return (
    <SafeAreaView className="flex-1 bg-slate-50 dark:bg-dark-bg">
      {useLiquidGlass ? (
        <BlurView
          intensity={80}
          tint={isDark ? "systemMaterialDark" : "systemChromeMaterialLight"}
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 20,
            paddingVertical: 16,
            borderBottomWidth: Platform.OS === "ios" ? 0.5 : 1,
            borderBottomColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(60,60,67,0.12)",
          }}
        >
          <TouchableOpacity onPress={() => router.back()} {...a11yButton("Go back")}>
            <Ionicons name="chevron-back" size={22} color={isDark ? "#F5F5F7" : "#0F172A"} />
          </TouchableOpacity>
          <Text
            className="ml-4 font-JakartaBold text-lg text-slate-900 dark:text-dark-text"
            {...a11yHeader("Help & Support")}
          >
            Help & Support
          </Text>
        </BlurView>
      ) : (
        <View className="flex-row items-center border-b border-slate-100 bg-white px-5 py-4 dark:border-dark-border dark:bg-dark-card">
          <TouchableOpacity onPress={() => router.back()} {...a11yButton("Go back")}>
            <Ionicons name="chevron-back" size={22} color={isDark ? "#F5F5F7" : "#0F172A"} />
          </TouchableOpacity>
          <Text
            className="ml-4 font-JakartaBold text-lg text-slate-900 dark:text-dark-text"
            {...a11yHeader("Help & Support")}
          >
            Help & Support
          </Text>
        </View>
      )}

      <ScrollView className="px-5" showsVerticalScrollIndicator={false}>
        <View className="mt-5 rounded-2xl bg-indigo-600 p-4 dark:bg-indigo-700">
          <Text className="font-JakartaBold text-base text-white">Need help right away?</Text>
          <Text className="mt-1 text-xs text-indigo-100">
            Average support response time: under 3 minutes
          </Text>
          <View className="mt-4 flex-row gap-2">
            <TouchableOpacity
              className="flex-1 flex-row items-center justify-center rounded-xl bg-white/20 px-3 py-3"
              onPress={startSupportChat}
              disabled={openingChat}
              {...a11yButton("Live chat with support", undefined, openingChat)}
            >
              {openingChat ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <Ionicons name="chatbox-ellipses-outline" size={16} color="white" />
              )}
              <Text className="ml-2 font-JakartaMedium text-white">Live Chat</Text>
            </TouchableOpacity>
            <TouchableOpacity
              className="flex-1 flex-row items-center justify-center rounded-xl bg-white/20 px-3 py-3"
              onPress={() => Linking.openURL("tel:+233302210926")}
              {...a11yButton("Call support")}
            >
              <Ionicons name="call-outline" size={16} color="white" />
              <Text className="ml-2 font-JakartaMedium text-white">Call Us</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View className="mt-4 rounded-2xl border border-slate-100 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
          <Text className="mb-2 font-JakartaMedium text-slate-800 dark:text-dark-text">
            Search FAQs
          </Text>
          <View className="flex-row items-center rounded-xl border border-slate-200 bg-slate-50 px-3 dark:border-dark-border dark:bg-dark-bg">
            <Ionicons name="search" size={16} color="#64748b" />
            <TextInput
              placeholder="Type a question"
              placeholderTextColor="#8E8E93"
              value={query}
              onChangeText={setQuery}
              className="flex-1 px-2 py-3 text-slate-900 dark:text-dark-text"
              accessibilityLabel="Search frequently asked questions"
            />
          </View>
        </View>

        <View className="mt-4 overflow-hidden rounded-2xl border border-slate-100 bg-white dark:border-dark-border dark:bg-dark-card">
          {filteredFaq.map((item, index) => {
            const open = openFaqId === item.id;
            return (
              <View key={item.id}>
                <TouchableOpacity
                  onPress={() => setOpenFaqId(open ? null : item.id)}
                  className="flex-row items-center justify-between px-4 py-4"
                  {...a11yButton(item.question, open ? "Collapse answer" : "Expand answer")}
                >
                  <Text className="flex-1 pr-3 font-JakartaMedium text-slate-900 dark:text-dark-text">
                    {item.question}
                  </Text>
                  <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color="#64748b" />
                </TouchableOpacity>
                {open && (
                  <View className="px-4 pb-4">
                    <Text className="text-sm leading-5 text-slate-600 dark:text-dark-text-secondary">
                      {item.answer}
                    </Text>
                  </View>
                )}
                {index !== filteredFaq.length - 1 && (
                  <View className="h-px bg-slate-100 dark:bg-dark-border" />
                )}
              </View>
            );
          })}
          {!filteredFaq.length && (
            <View className="items-center px-4 py-6">
              <Text className="text-slate-500 dark:text-dark-text-secondary">
                No FAQ matches your search.
              </Text>
            </View>
          )}
        </View>

        <View className="mb-8 mt-4 rounded-2xl border border-slate-100 bg-white p-4 dark:border-dark-border dark:bg-dark-card">
          <Text className="font-JakartaMedium text-slate-900 dark:text-dark-text">
            Support Tickets
          </Text>

          {tickets && tickets.length > 0 ? (
            tickets.slice(0, 3).map((ticket) => (
              <View
                key={ticket.id}
                className="mt-3 flex-row items-center justify-between border-b border-slate-100 pb-3 dark:border-dark-border"
              >
                <View className="mr-3 flex-1">
                  <Text
                    className="font-JakartaSemiBold text-sm text-slate-900 dark:text-dark-text"
                    numberOfLines={1}
                  >
                    {ticket.subject}
                  </Text>
                  <Text className="mt-0.5 text-xs text-slate-500 dark:text-dark-text-secondary">
                    {formatDate(ticket.created_at)} · {ticket.priority}
                  </Text>
                </View>
                <Text
                  className={`rounded-full px-2 py-1 font-JakartaBold text-[10px] uppercase ${
                    ticket.status === "resolved" || ticket.status === "closed"
                      ? "bg-emerald-100 text-emerald-700"
                      : ticket.status === "in_progress"
                        ? "bg-blue-100 text-blue-700"
                        : "bg-amber-100 text-amber-700"
                  }`}
                >
                  {ticket.status.replace("_", " ")}
                </Text>
              </View>
            ))
          ) : (
            <Text className="mt-2 text-xs text-slate-500 dark:text-dark-text-secondary">
              No recent support tickets.
            </Text>
          )}

          {ticketOpen && (
            <View className="mt-4 rounded-xl bg-slate-50 p-3 dark:bg-dark-bg">
              <TextInput
                value={subject}
                onChangeText={setSubject}
                placeholder="Subject"
                placeholderTextColor="#8E8E93"
                maxLength={200}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-dark-border dark:bg-dark-card dark:text-dark-text"
                accessibilityLabel="Ticket subject"
              />
              <TextInput
                value={message}
                onChangeText={setMessage}
                placeholder="Describe the issue..."
                placeholderTextColor="#8E8E93"
                multiline
                maxLength={5000}
                textAlignVertical="top"
                className="mt-2 min-h-[90px] rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-dark-border dark:bg-dark-card dark:text-dark-text"
                accessibilityLabel="Ticket message"
              />
              <View className="mt-2 flex-row gap-2">
                {PRIORITIES.map((p) => (
                  <TouchableOpacity
                    key={p}
                    onPress={() => setPriority(p)}
                    className={`flex-1 items-center rounded-full border py-1.5 ${
                      priority === p
                        ? "border-primary-500 bg-primary-500"
                        : "border-slate-200 bg-white dark:border-dark-border dark:bg-dark-card"
                    }`}
                    {...a11yButton(`Priority ${p}`, undefined, false, priority === p)}
                  >
                    <Text
                      className={`font-JakartaMedium text-xs capitalize ${
                        priority === p
                          ? "text-white"
                          : "text-slate-600 dark:text-dark-text-secondary"
                      }`}
                    >
                      {p}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View className="mt-3 flex-row gap-2">
                <TouchableOpacity
                  onPress={() => setTicketOpen(false)}
                  className="flex-1 items-center rounded-full border border-slate-200 py-2.5 dark:border-dark-border"
                  disabled={submitting}
                >
                  <Text className="font-JakartaMedium text-sm text-slate-600 dark:text-dark-text-secondary">
                    Cancel
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={submitTicket}
                  className="flex-1 items-center rounded-full bg-primary-500 py-2.5"
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="white" />
                  ) : (
                    <Text className="font-JakartaBold text-sm text-white">Submit</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}

          {!ticketOpen && (
            <TouchableOpacity
              onPress={() => setTicketOpen(true)}
              className="mt-4 items-center rounded-full bg-slate-900 py-3 dark:bg-primary-500"
              {...a11yButton("Create new support ticket")}
            >
              <Text className="font-JakartaBold text-white">Create New Ticket</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default Help;
