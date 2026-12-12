export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invite_token: string
          invited_by: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invite_token?: string
          invited_by: string
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invite_token?: string
          invited_by?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_conversations: {
        Row: {
          created_at: string
          id: string
          plan_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          plan_id: string
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          plan_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_conversations_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "wedding_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          plan_id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          plan_id: string
          role: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          plan_id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_messages_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "wedding_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          booking_id: string
          client_id: string | null
          created_at: string
          created_by: string
          id: string
          location: string | null
          notes: string | null
          plan_id: string | null
          starts_at: string
          status: string
          type: string
          updated_at: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          client_id?: string | null
          created_at?: string
          created_by?: string
          id?: string
          location?: string | null
          notes?: string | null
          plan_id?: string | null
          starts_at: string
          status?: string
          type?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          booking_id?: string
          client_id?: string | null
          created_at?: string
          created_by?: string
          id?: string
          location?: string | null
          notes?: string | null
          plan_id?: string | null
          starts_at?: string
          status?: string
          type?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "appointments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "wedding_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      aso_ebi_packages: {
        Row: {
          amount_paid: number
          created_at: string
          distribution_status: string
          fabric: string | null
          family_group: string
          id: string
          name: string
          notes: string | null
          plan_id: string
          price: number
          quantity: number
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          created_at?: string
          distribution_status?: string
          fabric?: string | null
          family_group?: string
          id?: string
          name: string
          notes?: string | null
          plan_id: string
          price?: number
          quantity?: number
        }
        Update: {
          amount_paid?: number
          created_at?: string
          distribution_status?: string
          fabric?: string | null
          family_group?: string
          id?: string
          name?: string
          notes?: string | null
          plan_id?: string
          price?: number
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "aso_ebi_packages_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "wedding_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_messages: {
        Row: {
          body: string
          booking_id: string
          created_at: string
          id: string
          image_path: string | null
          read_at: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          booking_id: string
          created_at?: string
          id?: string
          image_path?: string | null
          read_at?: string | null
          sender_id?: string
        }
        Update: {
          body?: string
          booking_id?: string
          created_at?: string
          id?: string
          image_path?: string | null
          read_at?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_messages_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_payments: {
        Row: {
          amount: number
          booking_id: string
          created_at: string
          due_date: string | null
          id: string
          kind: string
          label: string
          paid: number
          paid_at: string | null
          sort: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          booking_id: string
          created_at?: string
          due_date?: string | null
          id?: string
          kind?: string
          label: string
          paid?: number
          paid_at?: string | null
          sort?: number
          updated_at?: string
        }
        Update: {
          amount?: number
          booking_id?: string
          created_at?: string
          due_date?: string | null
          id?: string
          kind?: string
          label?: string
          paid?: number
          paid_at?: string | null
          sort?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_payments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          agreed_fee: number | null
          amount_received: number
          client_id: string
          couple_names: string | null
          created_at: string
          details: string | null
          guest_count: number | null
          id: string
          location: string | null
          notes: string | null
          plan_id: string
          planner_id: string | null
          planner_name: string | null
          requested_at: string | null
          service: string
          service_method: string
          status: string
          updated_at: string
          vendor_id: string
          vendor_note: string | null
          wedding_date: string | null
        }
        ComputedFields: never
        Insert: {
          agreed_fee?: number | null
          amount_received?: number
          client_id: string
          couple_names?: string | null
          created_at?: string
          details?: string | null
          guest_count?: number | null
          id?: string
          location?: string | null
          notes?: string | null
          plan_id: string
          planner_id?: string | null
          planner_name?: string | null
          requested_at?: string | null
          service: string
          service_method: string
          status?: string
          updated_at?: string
          vendor_id: string
          vendor_note?: string | null
          wedding_date?: string | null
        }
        Update: {
          agreed_fee?: number | null
          amount_received?: number
          client_id?: string
          couple_names?: string | null
          created_at?: string
          details?: string | null
          guest_count?: number | null
          id?: string
          location?: string | null
          notes?: string | null
          plan_id?: string
          planner_id?: string | null
          planner_name?: string | null
          requested_at?: string | null
          service?: string
          service_method?: string
          status?: string
          updated_at?: string
          vendor_id?: string
          vendor_note?: string | null
          wedding_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "wedding_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_planner_id_fkey"
            columns: ["planner_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_items: {
        Row: {
          achieved: boolean
          actual: number
          category: string
          created_at: string
          description: string | null
          estimated: number
          expense_date: string | null
          id: string
          notes: string | null
          paid: number
          plan_id: string
        }
        ComputedFields: never
        Insert: {
          achieved?: boolean
          actual?: number
          category: string
          created_at?: string
          description?: string | null
          estimated?: number
          expense_date?: string | null
          id?: string
          notes?: string | null
          paid?: number
          plan_id: string
        }
        Update: {
          achieved?: boolean
          actual?: number
          category?: string
          created_at?: string
          description?: string | null
          estimated?: number
          expense_date?: string | null
          id?: string
          notes?: string | null
          paid?: number
          plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_items_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "wedding_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      client_outreach_logs: {
        Row: {
          channel: string
          client_id: string
          created_at: string
          detail: string | null
          id: string
          invite_id: string | null
          plan_id: string | null
          provider: string | null
          recipient: string
          status: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          client_id: string
          created_at?: string
          detail?: string | null
          id?: string
          invite_id?: string | null
          plan_id?: string | null
          provider?: string | null
          recipient: string
          status?: string
        }
        Update: {
          channel?: string
          client_id?: string
          created_at?: string
          detail?: string | null
          id?: string
          invite_id?: string | null
          plan_id?: string | null
          provider?: string | null
          recipient?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_outreach_logs_invite_id_fkey"
            columns: ["invite_id"]
            isOneToOne: false
            referencedRelation: "external_vendor_invites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_outreach_logs_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "wedding_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      content_pages: {
        Row: {
          group_name: string
          id: string
          nav_label: string | null
          nav_location: string
          published: boolean
          slug: string
          sort: number
          summary: string | null
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          group_name?: string
          id?: string
          nav_label?: string | null
          nav_location?: string
          published?: boolean
          slug: string
          sort?: number
          summary?: string | null
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          group_name?: string
          id?: string
          nav_label?: string | null
          nav_location?: string
          published?: boolean
          slug?: string
          sort?: number
          summary?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      content_sections: {
        Row: {
          body: string | null
          cta_href: string | null
          cta_label: string | null
          enabled: boolean
          eyebrow: string | null
          heading: string | null
          id: string
          key: string
          kind: string
          page_id: string
          sort: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          cta_href?: string | null
          cta_label?: string | null
          enabled?: boolean
          eyebrow?: string | null
          heading?: string | null
          id?: string
          key: string
          kind?: string
          page_id: string
          sort?: number
          updated_at?: string
        }
        Update: {
          body?: string | null
          cta_href?: string | null
          cta_label?: string | null
          enabled?: boolean
          eyebrow?: string | null
          heading?: string | null
          id?: string
          key?: string
          kind?: string
          page_id?: string
          sort?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_sections_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "content_pages"
            referencedColumns: ["id"]
          },
        ]
      }
      error_reports: {
        Row: {
          boundary: string
          context: Json
          created_at: string
          detail: string | null
          id: string
          message: string
          url: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          boundary?: string
          context?: Json
          created_at?: string
          detail?: string | null
          id?: string
          message: string
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          boundary?: string
          context?: Json
          created_at?: string
          detail?: string | null
          id?: string
          message?: string
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      push_deliveries: {
        Row: {
          endpoint: string
          error: string | null
          notification_id: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          endpoint: string
          error?: string | null
          notification_id: string
          sent_at?: string
        }
        Update: {
          endpoint?: string
          error?: string | null
          notification_id?: string
          sent_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_seen_at: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_seen_at?: string
          p256dh: string
          user_agent?: string | null
          user_id?: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_seen_at?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      vendor_link_checks: {
        Row: {
          checked_at: string
          checked_by: string | null
          id: string
          reachable: boolean
          status_code: number | null
          url: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          checked_by?: string | null
          id?: string
          reachable: boolean
          status_code?: number | null
          url: string
          vendor_id: string
        }
        Update: {
          checked_at?: string
          checked_by?: string | null
          id?: string
          reachable?: boolean
          status_code?: number | null
          url?: string
          vendor_id?: string
        }
        Relationships: []
      }
      email_outbox: {
        Row: {
          body: string
          booking_id: string | null
          created_at: string
          dedupe_key: string
          error: string | null
          id: string
          kind: string
          link: string | null
          provider: string
          recipient_id: string
          sent_at: string | null
          sent_by: string | null
          status: string
          subject: string
          to_email: string
        }
        ComputedFields: never
        Insert: {
          body: string
          booking_id?: string | null
          created_at?: string
          dedupe_key: string
          error?: string | null
          id?: string
          kind: string
          link?: string | null
          provider?: string
          recipient_id: string
          sent_at?: string | null
          sent_by?: string | null
          status?: string
          subject: string
          to_email: string
        }
        Update: {
          body?: string
          booking_id?: string | null
          created_at?: string
          dedupe_key?: string
          error?: string | null
          id?: string
          kind?: string
          link?: string | null
          provider?: string
          recipient_id?: string
          sent_at?: string | null
          sent_by?: string | null
          status?: string
          subject?: string
          to_email?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_outbox_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      external_vendor_invites: {
        Row: {
          agreed_amount: number | null
          booking_id: string | null
          budget_allocated: number | null
          budget_item_id: string | null
          category: string
          city: string | null
          claimed_at: string | null
          claimed_by: string | null
          claimed_vendor_id: string | null
          client_id: string
          converted_at: string | null
          converted_by: string | null
          created_at: string
          id: string
          invite_token: string
          last_notified_at: string | null
          message: string
          notified_channels: string[]
          plan_id: string
          state: string
          status: string
          updated_at: string
          vendor_email: string
          vendor_name: string
          vendor_phone: string | null
          viewed_at: string | null
          wedding_date: string | null
        }
        ComputedFields: never
        Insert: {
          agreed_amount?: number | null
          booking_id?: string | null
          budget_allocated?: number | null
          budget_item_id?: string | null
          category: string
          city?: string | null
          claimed_at?: string | null
          claimed_by?: string | null
          claimed_vendor_id?: string | null
          client_id?: string
          converted_at?: string | null
          converted_by?: string | null
          created_at?: string
          id?: string
          invite_token?: string
          last_notified_at?: string | null
          message: string
          notified_channels?: string[]
          plan_id: string
          state: string
          status?: string
          updated_at?: string
          vendor_email: string
          vendor_name: string
          vendor_phone?: string | null
          viewed_at?: string | null
          wedding_date?: string | null
        }
        Update: {
          agreed_amount?: number | null
          booking_id?: string | null
          budget_allocated?: number | null
          budget_item_id?: string | null
          category?: string
          city?: string | null
          claimed_at?: string | null
          claimed_by?: string | null
          claimed_vendor_id?: string | null
          client_id?: string
          converted_at?: string | null
          converted_by?: string | null
          created_at?: string
          id?: string
          invite_token?: string
          last_notified_at?: string | null
          message?: string
          notified_channels?: string[]
          plan_id?: string
          state?: string
          status?: string
          updated_at?: string
          vendor_email?: string
          vendor_name?: string
          vendor_phone?: string | null
          viewed_at?: string | null
          wedding_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "external_vendor_invites_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "external_vendor_invites_budget_item_id_fkey"
            columns: ["budget_item_id"]
            isOneToOne: false
            referencedRelation: "budget_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "external_vendor_invites_claimed_vendor_id_fkey"
            columns: ["claimed_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "external_vendor_invites_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "wedding_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      guests: {
        Row: {
          contact: string | null
          created_at: string
          group_name: string | null
          id: string
          invitation_status: string
          name: string
          notes: string | null
          party_size: number
          plan_id: string
          rsvp_status: string
        }
        ComputedFields: never
        Insert: {
          contact?: string | null
          created_at?: string
          group_name?: string | null
          id?: string
          invitation_status?: string
          name: string
          notes?: string | null
          party_size?: number
          plan_id: string
          rsvp_status?: string
        }
        Update: {
          contact?: string | null
          created_at?: string
          group_name?: string | null
          id?: string
          invitation_status?: string
          name?: string
          notes?: string | null
          party_size?: number
          plan_id?: string
          rsvp_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "guests_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "wedding_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          dedupe_key: string
          id: string
          kind: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          dedupe_key: string
          id?: string
          kind: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          dedupe_key?: string
          id?: string
          kind?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      payment_intents: {
        Row: {
          access_code: string | null
          amount_kobo: number
          authorization_url: string | null
          created_at: string
          currency: string
          gateway: string
          gateway_message: string | null
          id: string
          paid_at: string | null
          reference: string
          settled_at: string | null
          status: string
          tier: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_code?: string | null
          amount_kobo: number
          authorization_url?: string | null
          created_at?: string
          currency?: string
          gateway?: string
          gateway_message?: string | null
          id?: string
          paid_at?: string | null
          reference?: string
          settled_at?: string | null
          status?: string
          tier: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_code?: string | null
          amount_kobo?: number
          authorization_url?: string | null
          created_at?: string
          currency?: string
          gateway?: string
          gateway_message?: string | null
          id?: string
          paid_at?: string | null
          reference?: string
          settled_at?: string | null
          status?: string
          tier?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      plan_edit_log: {
        Row: {
          created_at: string
          id: string
          plan_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          plan_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          plan_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_edit_log_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "wedding_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_timeline: {
        Row: {
          booking_id: string | null
          ceremony: string
          created_at: string
          done: boolean
          duration_minutes: number | null
          id: string
          notes: string | null
          owner: string | null
          plan_id: string
          sort_order: number
          start_time: string | null
          title: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          ceremony?: string
          created_at?: string
          done?: boolean
          duration_minutes?: number | null
          id?: string
          notes?: string | null
          owner?: string | null
          plan_id: string
          sort_order?: number
          start_time?: string | null
          title: string
          vendor_id?: string | null
        }
        Update: {
          booking_id?: string | null
          ceremony?: string
          created_at?: string
          done?: boolean
          duration_minutes?: number | null
          id?: string
          notes?: string | null
          owner?: string | null
          plan_id?: string
          sort_order?: number
          start_time?: string | null
          title?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "plan_timeline_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_timeline_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "wedding_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_timeline_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          group_name: string
          key: string
          label: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          group_name?: string
          key: string
          label: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          group_name?: string
          key?: string
          label?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      portfolio_posts: {
        Row: {
          caption: string
          category: string | null
          created_at: string
          id: string
          images: string[]
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          caption?: string
          category?: string | null
          created_at?: string
          id?: string
          images?: string[]
          vendor_id: string
        }
        Update: {
          caption?: string
          category?: string | null
          created_at?: string
          id?: string
          images?: string[]
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portfolio_posts_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          city: string | null
          created_at: string
          default_workspace: string
          full_name: string
          id: string
          phone: string | null
          state: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          default_workspace?: string
          full_name?: string
          id: string
          phone?: string | null
          state?: string | null
        }
        Update: {
          city?: string | null
          created_at?: string
          default_workspace?: string
          full_name?: string
          id?: string
          phone?: string | null
          state?: string | null
        }
        Relationships: []
      }
      saved_vendors: {
        Row: {
          created_at: string
          id: string
          plan_id: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          plan_id: string
          vendor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          plan_id?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_vendors_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "wedding_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_vendors_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          created_at: string
          description: string | null
          done: boolean
          due_date: string | null
          id: string
          name: string
          notes: string | null
          plan_id: string
          priority: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          done?: boolean
          due_date?: string | null
          id?: string
          name: string
          notes?: string | null
          plan_id: string
          priority?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          done?: boolean
          due_date?: string | null
          id?: string
          name?: string
          notes?: string | null
          plan_id?: string
          priority?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "wedding_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          contact: string | null
          created_at: string
          id: string
          name: string
          notes: string | null
          plan_id: string
          responsibilities: string | null
          role: string | null
        }
        ComputedFields: never
        Insert: {
          contact?: string | null
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          plan_id: string
          responsibilities?: string | null
          role?: string | null
        }
        Update: {
          contact?: string | null
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          plan_id?: string
          responsibilities?: string | null
          role?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_members_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "wedding_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      user_entitlements: {
        Row: {
          amount_paid: number
          created_at: string
          expires_at: string | null
          extended_at: string | null
          extended_by: string | null
          extended_by_email: string | null
          id: string
          payment_reference: string | null
          recorded_by: string | null
          recorded_by_email: string | null
          revoked_at: string | null
          revoked_by: string | null
          revoked_by_email: string | null
          starts_at: string
          status: string
          tier: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          created_at?: string
          expires_at?: string | null
          extended_at?: string | null
          extended_by?: string | null
          extended_by_email?: string | null
          id?: string
          payment_reference?: string | null
          recorded_by?: string | null
          recorded_by_email?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          revoked_by_email?: string | null
          starts_at?: string
          status?: string
          tier: string
          user_id: string
        }
        Update: {
          amount_paid?: number
          created_at?: string
          expires_at?: string | null
          extended_at?: string | null
          extended_by?: string | null
          extended_by_email?: string | null
          id?: string
          payment_reference?: string | null
          recorded_by?: string | null
          recorded_by_email?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          revoked_by_email?: string | null
          starts_at?: string
          status?: string
          tier?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          granted_at: string
          granted_before_tracking: boolean
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          granted_before_tracking?: boolean
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_before_tracking?: boolean
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vendor_categories: {
        Row: {
          active: boolean
          id: number
          name: string
          sort: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          id?: number
          name: string
          sort?: number
        }
        Update: {
          active?: boolean
          id?: number
          name?: string
          sort?: number
        }
        Relationships: []
      }
      vendor_contacts: {
        Row: {
          phone: string | null
          updated_at: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          phone?: string | null
          updated_at?: string
          vendor_id: string
        }
        Update: {
          phone?: string | null
          updated_at?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_contacts_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: true
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_payout_accounts: {
        Row: {
          account_name: string
          account_number: string
          bank_name: string
          updated_at: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          account_name: string
          account_number: string
          bank_name: string
          updated_at?: string
          vendor_id: string
        }
        Update: {
          account_name?: string
          account_number?: string
          bank_name?: string
          updated_at?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_payout_accounts_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: true
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_reviews: {
        Row: {
          booking_id: string
          client_id: string
          comment: string | null
          created_at: string
          id: string
          rating: number
          reviewer_name: string | null
          updated_at: string
          vendor_id: string
          vendor_reply: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          client_id: string
          comment?: string | null
          created_at?: string
          id?: string
          rating: number
          reviewer_name?: string | null
          updated_at?: string
          vendor_id: string
          vendor_reply?: string | null
        }
        Update: {
          booking_id?: string
          client_id?: string
          comment?: string | null
          created_at?: string
          id?: string
          rating?: number
          reviewer_name?: string | null
          updated_at?: string
          vendor_id?: string
          vendor_reply?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vendor_reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_reviews_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_services: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          name: string
          price: string | null
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          price?: string | null
          vendor_id: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          price?: string | null
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_services_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_unavailability: {
        Row: {
          created_at: string
          date: string
          id: string
          reason: string | null
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          id?: string
          reason?: string | null
          vendor_id: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          reason?: string | null
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_unavailability_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendors: {
        Row: {
          auto_approval_at: string | null
          business_name: string
          cac_number: string | null
          categories: string[]
          city: string | null
          created_at: string
          decline_reason: string | null
          description: string | null
          id: string
          planning_packages: string[]
          price_range: string | null
          price_tier: string | null
          service_areas: string | null
          social_links: string[]
          social_verified: boolean
          state: string | null
          status: string
          status_reason: string | null
          status_updated_at: string | null
          user_id: string
          years_experience: number | null
        }
        ComputedFields: never
        Insert: {
          auto_approval_at?: string | null
          business_name: string
          cac_number?: string | null
          categories?: string[]
          city?: string | null
          created_at?: string
          decline_reason?: string | null
          description?: string | null
          id?: string
          planning_packages?: string[]
          price_range?: string | null
          price_tier?: string | null
          service_areas?: string | null
          social_links?: string[]
          social_verified?: boolean
          state?: string | null
          status?: string
          status_reason?: string | null
          status_updated_at?: string | null
          user_id: string
          years_experience?: number | null
        }
        Update: {
          auto_approval_at?: string | null
          business_name?: string
          cac_number?: string | null
          categories?: string[]
          city?: string | null
          created_at?: string
          decline_reason?: string | null
          description?: string | null
          id?: string
          planning_packages?: string[]
          price_range?: string | null
          price_tier?: string | null
          service_areas?: string | null
          social_links?: string[]
          social_verified?: boolean
          state?: string | null
          status?: string
          status_reason?: string | null
          status_updated_at?: string | null
          user_id?: string
          years_experience?: number | null
        }
        Relationships: []
      }
      wedding_plans: {
        Row: {
          amount_paid: number
          city: string | null
          couple_names: string
          couple_user_id: string | null
          created_at: string
          cultural_requirements: string | null
          currency: string
          guest_count: number | null
          handoff_code: string | null
          handoff_created_at: string | null
          handoff_expires_at: string | null
          hashtag: string | null
          id: string
          notes: string | null
          planner_id: string | null
          priorities: string | null
          state: string | null
          status: string
          total_budget: number
          user_id: string
          venue: string | null
          wedding_date: string | null
          wedding_type: string
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          city?: string | null
          couple_names: string
          couple_user_id?: string | null
          created_at?: string
          cultural_requirements?: string | null
          currency?: string
          guest_count?: number | null
          handoff_code?: string | null
          handoff_created_at?: string | null
          handoff_expires_at?: string | null
          hashtag?: string | null
          id?: string
          notes?: string | null
          planner_id?: string | null
          priorities?: string | null
          state?: string | null
          status?: string
          total_budget?: number
          user_id: string
          venue?: string | null
          wedding_date?: string | null
          wedding_type?: string
        }
        Update: {
          amount_paid?: number
          city?: string | null
          couple_names?: string
          couple_user_id?: string | null
          created_at?: string
          cultural_requirements?: string | null
          currency?: string
          guest_count?: number | null
          handoff_code?: string | null
          handoff_created_at?: string | null
          handoff_expires_at?: string | null
          hashtag?: string | null
          id?: string
          notes?: string | null
          planner_id?: string | null
          priorities?: string | null
          state?: string | null
          status?: string
          total_budget?: number
          user_id?: string
          venue?: string | null
          wedding_date?: string | null
          wedding_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "wedding_plans_planner_id_fkey"
            columns: ["planner_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      vendor_busy_dates: {
        Row: {
          date: string | null
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          date?: string | null
          vendor_id?: string | null
        }
        Update: {
          date?: string | null
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vendor_unavailability_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_admin_invitation: { Args: { _token: string }; Returns: Json }
      admin_invitation_preview_limited: { Args: { _token: string }; Returns: Json }
      delete_my_account: { Args: Record<string, never>; Returns: boolean }
      export_my_data: { Args: Record<string, never>; Returns: Json }
      rate_limit_hit: {
        Args: { _bucket: string; _max: number; _subject: string | null; _window_seconds: number }
        Returns: boolean
      }
      record_vendor_link_checks: { Args: { _results: Json; _vendor: string }; Returns: number }
      send_due_reminders: { Args: Record<string, never>; Returns: number }
      activate_vendor_workspace: {
        Args: {
          _business_name: string
          _category?: string
          _city?: string
          _phone?: string
          _planner?: boolean
          _state?: string
        }
        Returns: Json
      }
      admin_account_lookup: { Args: { _email: string }; Returns: Json }
      admin_broadcast: {
        Args: { _body: string; _title: string }
        Returns: number
      }
      admin_create_invitation: { Args: { _email: string }; Returns: Json }
      admin_extend_entitlement: {
        Args: { _id: string; _months?: number }
        Returns: string
      }
      admin_find_accounts: {
        Args: { _q: string }
        Returns: {
          active_tiers: string[]
          email: string
          full_name: string
          user_id: string
        }[]
      }
      admin_grant_admin_role: { Args: { _email: string }; Returns: string }
      admin_grant_entitlement: {
        Args: {
          _amount?: number
          _months?: number
          _reference?: string
          _tier: string
          _user: string
        }
        Returns: string
      }
      admin_invitation_email: { Args: { _id: string }; Returns: Json }
      admin_list_admins: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          full_name: string
          granted_at: string
          granted_before_tracking: boolean
          user_id: string
        }[]
      }
      admin_list_invitations: {
        Args: Record<PropertyKey, never>
        Returns: {
          accepted_at: string
          accepted_by: string
          accepted_email: string
          email: string
          expires_at: string
          id: string
          invite_token: string
          invited_at: string
          invited_by: string
          inviter_name: string
          status: string
        }[]
      }
      admin_reset_plan_edits: { Args: { _plan: string }; Returns: number }
      admin_revoke_admin_role: { Args: { _user_id: string }; Returns: boolean }
      admin_revoke_entitlement: { Args: { _id: string }; Returns: boolean }
      admin_revoke_invitation: { Args: { _id: string }; Returns: boolean }
      approve_verified_vendor: { Args: { _vendor: string }; Returns: string }
      attach_payment_intent_link: {
        Args: { _access_code: string; _reference: string; _url: string }
        Returns: boolean
      }
      booking_participant_contacts: {
        Args: { _booking: string }
        Returns: {
          email: string
          full_name: string
          side: string
          user_id: string
        }[]
      }
      booking_plan: { Args: { _booking: string }; Returns: string }
      claim_external_invite: { Args: { _token: string }; Returns: Json }
      claim_plan: { Args: { _code: string }; Returns: string }
      convert_external_invite_to_booking: {
        Args: {
          _agreed_amount?: number
          _invite: string
          _notes?: string
          _requested_at?: string
          _service?: string
          _service_method?: string
        }
        Returns: Json
      }
      create_payment_intent: { Args: { _tier: string }; Returns: Json }
      create_plan_handoff: { Args: { _plan: string }; Returns: Json }
      decline_external_invite: { Args: { _token: string }; Returns: Json }
      finish_lifecycle_email: {
        Args: { _dedupe: string; _error?: string; _status: string }
        Returns: boolean
      }
      get_admin_invitation_preview: { Args: { _token: string }; Returns: Json }
      get_external_invite: { Args: { _token: string }; Returns: Json }
      get_platform_analytics: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      has_active_entitlement: {
        Args: { _tier: string; _user: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_vendor_pro: { Args: { _user: string }; Returns: boolean }
      is_booking_participant: { Args: { _booking: string }; Returns: boolean }
      is_vendor_owner: { Args: { _vendor: string }; Returns: boolean }
      lagos_day_start: { Args: Record<PropertyKey, never>; Returns: string }
      log_lifecycle_email: {
        Args: {
          _body: string
          _booking: string
          _dedupe: string
          _kind: string
          _link: string
          _recipient: string
          _subject: string
          _to: string
        }
        Returns: boolean
      }
      log_outreach: {
        Args: {
          _channel: string
          _detail?: string
          _invite?: string
          _plan?: string
          _provider?: string
          _recipient: string
          _status?: string
        }
        Returns: number
      }
      mark_external_invite_viewed: { Args: { _token: string }; Returns: Json }
      my_usage_today: { Args: { _plan: string }; Returns: Json }
      notify: {
        Args: {
          _body: string
          _key: string
          _kind: string
          _link: string
          _title: string
          _user: string
        }
        Returns: undefined
      }
      notify_booking_party: {
        Args: {
          _body: string
          _booking: string
          _key: string
          _kind: string
          _title: string
        }
        Returns: undefined
      }
      outreach_daily_cap: { Args: { _channel: string }; Returns: number }
      outreach_quota: {
        Args: { _channel: string }
        Returns: {
          cap: number
          remaining: number
          used: number
        }[]
      }
      owns_plan: { Args: { _plan: string }; Returns: boolean }
      payment_intent_status: { Args: { _reference: string }; Returns: Json }
      plan_handoff_preview: { Args: { _code: string }; Returns: Json }
      pro_vendor_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      seed_booking_milestones: { Args: { _booking: string }; Returns: number }
      settle_payment_intent: {
        Args: {
          _gateway_message?: string
          _paid_amount_kobo: number
          _reference: string
        }
        Returns: Json
      }
      tier_price_kobo: { Args: { _tier: string }; Returns: number }
    }
    Enums: {
      app_role: "client" | "vendor" | "system_admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["client", "vendor", "system_admin"],
    },
  },
} as const
