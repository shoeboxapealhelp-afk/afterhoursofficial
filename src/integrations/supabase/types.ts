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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      admin_audit_log: {
        Row: {
          action: string
          actor: string
          created_at: string
          details: NonNullable<Json>
          id: string
          target: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target?: string | null
        }
        Update: {
          action?: string
          actor?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target?: string | null
        }
        Relationships: []
      }
      announcement_reads: {
        Row: {
          announcement_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          read_at?: string
          user_id?: string
        }
        Update: {
          announcement_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_reads_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          body: string
          created_at: string
          id: string
          published: boolean
          title: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          published?: boolean
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          published?: boolean
          title?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      arcade_events: {
        Row: {
          action: string
          actor: string
          amount: number
          created_at: string
          details: NonNullable<Json>
          id: string
          ticket_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor: string
          amount?: number
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          ticket_id?: string | null
          user_id: string
        }
        Update: {
          action?: string
          actor?: string
          amount?: number
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          ticket_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "arcade_events_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "arcade_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      arcade_ticket_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          image_paths: string[]
          sender_id: string | null
          sender_label: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: string
          image_paths?: string[]
          sender_id?: string | null
          sender_label: string
          ticket_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          image_paths?: string[]
          sender_id?: string | null
          sender_label?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "arcade_ticket_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "arcade_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      arcade_tickets: {
        Row: {
          amount: number
          claimed_at: string | null
          claimed_by_user_id: string | null
          created_at: string
          id: string
          kind: string
          minecraft_username: string
          resolution: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
          subject: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          claimed_at?: string | null
          claimed_by_user_id?: string | null
          created_at?: string
          id?: string
          kind: string
          minecraft_username?: string
          resolution?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          subject: string
          user_id: string
        }
        Update: {
          amount?: number
          claimed_at?: string | null
          claimed_by_user_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          minecraft_username?: string
          resolution?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          subject?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "arcade_tickets_claimed_by_user_id_fkey"
            columns: ["claimed_by_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arcade_tickets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      badges: {
        Row: {
          description: string
          icon: string
          id: string
          name: string
          rarity: string
          tone: string
        }
        ComputedFields: never
        Insert: {
          description: string
          icon?: string
          id: string
          name: string
          rarity?: string
          tone?: string
        }
        Update: {
          description?: string
          icon?: string
          id?: string
          name?: string
          rarity?: string
          tone?: string
        }
        Relationships: []
      }
      banned_emails: {
        Row: {
          created_at: string
          email: string
          reason: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          reason?: string
          username?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          reason?: string
          username?: string | null
        }
        Relationships: []
      }
      chip_wallets: {
        Row: {
          balance: number
          debt: number
          pending_loss_id: string | null
          pending_win: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          debt?: number
          pending_loss_id?: string | null
          pending_win?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          debt?: number
          pending_loss_id?: string | null
          pending_win?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      conversation_participants: {
        Row: {
          conversation_id: string
          last_read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          last_read_at?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          last_read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          last_message_at: string
          user_a: string
          user_b: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_message_at?: string
          user_a: string
          user_b: string
        }
        Update: {
          created_at?: string
          id?: string
          last_message_at?: string
          user_a?: string
          user_b?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_user_a_fkey"
            columns: ["user_a"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_user_b_fkey"
            columns: ["user_b"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      direct_messages: {
        Row: {
          body: string
          coin_amount: number | null
          coin_claimed_at: string | null
          coin_claimed_by: string | null
          conversation_id: string
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          edited_at: string | null
          forwarded_from_author: string | null
          gif_url: string | null
          id: string
          image_paths: string[]
          reply_to_message_id: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          coin_amount?: number | null
          coin_claimed_at?: string | null
          coin_claimed_by?: string | null
          conversation_id: string
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          edited_at?: string | null
          forwarded_from_author?: string | null
          gif_url?: string | null
          id?: string
          image_paths?: string[]
          reply_to_message_id?: string | null
          sender_id?: string
        }
        Update: {
          body?: string
          coin_amount?: number | null
          coin_claimed_at?: string | null
          coin_claimed_by?: string | null
          conversation_id?: string
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          edited_at?: string | null
          forwarded_from_author?: string | null
          gif_url?: string | null
          id?: string
          image_paths?: string[]
          reply_to_message_id?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "direct_messages_coin_claimed_by_fkey"
            columns: ["coin_claimed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "direct_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "direct_messages_reply_to_message_id_fkey"
            columns: ["reply_to_message_id"]
            isOneToOne: false
            referencedRelation: "direct_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "direct_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_bans: {
        Row: {
          created_at: string
          group_id: string
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          reason?: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_bans_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_bans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_boosts: {
        Row: {
          created_at: string
          group_id: string
          quantity: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          quantity?: number
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          quantity?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_boosts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_calls: {
        Row: {
          caller_id: string
          created_at: string
          group_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          caller_id: string
          created_at?: string
          group_id: string
          id?: string
        }
        Update: {
          caller_id?: string
          created_at?: string
          group_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_calls_caller_id_fkey"
            columns: ["caller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_calls_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_custom_roles: {
        Row: {
          color: string
          created_at: string
          group_id: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          group_id: string
          id?: string
          name: string
        }
        Update: {
          color?: string
          created_at?: string
          group_id?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_custom_roles_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_events: {
        Row: {
          actor_id: string
          body: string
          created_at: string
          group_id: string
          id: string
          kind: string
          source_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          body: string
          created_at?: string
          group_id: string
          id?: string
          kind?: string
          source_message_id?: string | null
        }
        Update: {
          actor_id?: string
          body?: string
          created_at?: string
          group_id?: string
          id?: string
          kind?: string
          source_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "group_events_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_media: {
        Row: {
          background_path: string | null
          entry_sound_path: string | null
          exit_sound_path: string | null
          group_id: string
          sound_path: string | null
        }
        ComputedFields: never
        Insert: {
          background_path?: string | null
          entry_sound_path?: string | null
          exit_sound_path?: string | null
          group_id: string
          sound_path?: string | null
        }
        Update: {
          background_path?: string | null
          entry_sound_path?: string | null
          exit_sound_path?: string | null
          group_id?: string
          sound_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "group_media_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: true
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_member_custom_roles: {
        Row: {
          group_id: string
          role_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          role_id: string
          user_id: string
        }
        Update: {
          group_id?: string
          role_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_member_custom_roles_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_member_custom_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "group_custom_roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_member_custom_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          group_id: string
          joined_at: string
          last_read_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          joined_at?: string
          last_read_at?: string
          role?: string
          user_id: string
        }
        Update: {
          group_id?: string
          joined_at?: string
          last_read_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_messages: {
        Row: {
          body: string
          coin_amount: number | null
          coin_claimed_at: string | null
          coin_claimed_by: string | null
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          edited_at: string | null
          forwarded_from_author: string | null
          gif_url: string | null
          group_id: string
          id: string
          image_paths: string[]
          reply_to_message_id: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          coin_amount?: number | null
          coin_claimed_at?: string | null
          coin_claimed_by?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          edited_at?: string | null
          forwarded_from_author?: string | null
          gif_url?: string | null
          group_id: string
          id?: string
          image_paths?: string[]
          reply_to_message_id?: string | null
          sender_id?: string
        }
        Update: {
          body?: string
          coin_amount?: number | null
          coin_claimed_at?: string | null
          coin_claimed_by?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          edited_at?: string | null
          forwarded_from_author?: string | null
          gif_url?: string | null
          group_id?: string
          id?: string
          image_paths?: string[]
          reply_to_message_id?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_messages_coin_claimed_by_fkey"
            columns: ["coin_claimed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_messages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_messages_reply_to_message_id_fkey"
            columns: ["reply_to_message_id"]
            isOneToOne: false
            referencedRelation: "group_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_pins: {
        Row: {
          created_at: string
          group_id: string
          message_id: string
          pinned_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          message_id: string
          pinned_by: string
        }
        Update: {
          created_at?: string
          group_id?: string
          message_id?: string
          pinned_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_pins_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_pins_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "group_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_pins_pinned_by_fkey"
            columns: ["pinned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_soundboard_clips: {
        Row: {
          created_at: string
          created_by: string
          group_id: string
          id: string
          name: string
          path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          group_id: string
          id?: string
          name: string
          path: string
        }
        Update: {
          created_at?: string
          created_by?: string
          group_id?: string
          id?: string
          name?: string
          path?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_soundboard_clips_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_soundboard_clips_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_voice_participants: {
        Row: {
          group_id: string
          joined_at: string
          last_seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          joined_at?: string
          last_seen_at?: string
          user_id: string
        }
        Update: {
          group_id?: string
          joined_at?: string
          last_seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_voice_participants_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_voice_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          accent_color: string
          badge_tag: string
          banner_path: string | null
          boost_count: number
          category: string
          created_at: string
          custom_id: string
          description: string
          icon_path: string | null
          id: string
          invite_slug: string | null
          last_message_at: string | null
          name: string
          owner_id: string
          partnered: boolean
          password_hash: string | null
          visibility: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          badge_tag?: string
          banner_path?: string | null
          boost_count?: number
          category?: string
          created_at?: string
          custom_id?: string
          description?: string
          icon_path?: string | null
          id?: string
          invite_slug?: string | null
          last_message_at?: string | null
          name: string
          owner_id: string
          partnered?: boolean
          password_hash?: string | null
          visibility?: string
        }
        Update: {
          accent_color?: string
          badge_tag?: string
          banner_path?: string | null
          boost_count?: number
          category?: string
          created_at?: string
          custom_id?: string
          description?: string
          icon_path?: string | null
          id?: string
          invite_slug?: string | null
          last_message_at?: string | null
          name?: string
          owner_id?: string
          partnered?: boolean
          password_hash?: string | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "groups_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      helper_sessions: {
        Row: {
          active: boolean
          group_id: string
          started_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          group_id: string
          started_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          group_id?: string
          started_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "helper_sessions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "helper_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      legacy_account_links: {
        Row: {
          created_at: string
          email: string
          linked_at: string | null
          lovable_user_id: string | null
          original_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          linked_at?: string | null
          lovable_user_id?: string | null
          original_user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          linked_at?: string | null
          lovable_user_id?: string | null
          original_user_id?: string
        }
        Relationships: []
      }
      maintenance_test_accounts: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      moderation_actions: {
        Row: {
          action: string
          actor: string
          created_at: string
          expires_at: string | null
          group_id: string | null
          id: string
          reason: string
          revoked_at: string | null
          scope: string
          target_user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor: string
          created_at?: string
          expires_at?: string | null
          group_id?: string | null
          id?: string
          reason?: string
          revoked_at?: string | null
          scope: string
          target_user_id: string
        }
        Update: {
          action?: string
          actor?: string
          created_at?: string
          expires_at?: string | null
          group_id?: string | null
          id?: string
          reason?: string
          revoked_at?: string | null
          scope?: string
          target_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moderation_actions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moderator_applications: {
        Row: {
          age: number
          contact_handle: string
          created_at: string
          experience: string
          id: string
          moderator_granted_at: string | null
          motivation: string
          review_note: string
          reviewed_at: string | null
          reviewer_id: string | null
          status: string
          timezone: string
          user_id: string
          weekly_availability: string
        }
        ComputedFields: never
        Insert: {
          age: number
          contact_handle: string
          created_at?: string
          experience: string
          id?: string
          moderator_granted_at?: string | null
          motivation: string
          review_note?: string
          reviewed_at?: string | null
          reviewer_id?: string | null
          status?: string
          timezone: string
          user_id: string
          weekly_availability: string
        }
        Update: {
          age?: number
          contact_handle?: string
          created_at?: string
          experience?: string
          id?: string
          moderator_granted_at?: string | null
          motivation?: string
          review_note?: string
          reviewed_at?: string | null
          reviewer_id?: string | null
          status?: string
          timezone?: string
          user_id?: string
          weekly_availability?: string
        }
        Relationships: [
          {
            foreignKeyName: "moderator_applications_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderator_applications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moderator_roster: {
        Row: {
          application_id: string | null
          created_at: string
          created_by: string
          email: string
          id: string
          permissions: string[]
          revoked_at: string | null
          used_at: string | null
          user_id: string | null
          username: string
        }
        ComputedFields: never
        Insert: {
          application_id?: string | null
          created_at?: string
          created_by: string
          email: string
          id?: string
          permissions?: string[]
          revoked_at?: string | null
          used_at?: string | null
          user_id?: string | null
          username: string
        }
        Update: {
          application_id?: string | null
          created_at?: string
          created_by?: string
          email?: string
          id?: string
          permissions?: string[]
          revoked_at?: string | null
          used_at?: string | null
          user_id?: string | null
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "moderator_roster_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "moderator_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nour_quiz_results: {
        Row: {
          badge_id: string
          completed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge_id: string
          completed_at?: string
          user_id: string
        }
        Update: {
          badge_id?: string
          completed_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nour_quiz_results_badge_id_fkey"
            columns: ["badge_id"]
            isOneToOne: false
            referencedRelation: "badges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nour_quiz_results_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_podium: {
        Row: {
          group_id: string
          place: number
        }
        ComputedFields: never
        Insert: {
          group_id: string
          place: number
        }
        Update: {
          group_id?: string
          place?: number
        }
        Relationships: [
          {
            foreignKeyName: "partner_podium_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: true
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_requests: {
        Row: {
          created_at: string
          group_id: string
          id: string
          owner_id: string
          resolved_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          owner_id: string
          resolved_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          owner_id?: string
          resolved_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_requests_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      premium_entitlements: {
        Row: {
          active: boolean
          granted_at: string
          granted_by: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          granted_at?: string
          granted_by: string
          user_id: string
        }
        Update: {
          active?: boolean
          granted_at?: string
          granted_by?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "premium_entitlements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          accent_color: string
          account_created_at: string | null
          avatar_path: string | null
          bio: string
          created_at: string
          deleted_at: string | null
          deleted_number: number | null
          discoverable: boolean
          display_name: string
          id: string
          notify_dm: boolean
          notify_groups: boolean
          onboarded: boolean
          theme_preference: string | null
          updated_at: string
          username: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          account_created_at?: string | null
          avatar_path?: string | null
          bio?: string
          created_at?: string
          deleted_at?: string | null
          deleted_number?: number | null
          discoverable?: boolean
          display_name: string
          id: string
          notify_dm?: boolean
          notify_groups?: boolean
          onboarded?: boolean
          theme_preference?: string | null
          updated_at?: string
          username: string
        }
        Update: {
          accent_color?: string
          account_created_at?: string | null
          avatar_path?: string | null
          bio?: string
          created_at?: string
          deleted_at?: string | null
          deleted_number?: number | null
          discoverable?: boolean
          display_name?: string
          id?: string
          notify_dm?: boolean
          notify_groups?: boolean
          onboarded?: boolean
          theme_preference?: string | null
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          attachment_paths: string[]
          case_number: number
          category: string
          created_at: string
          details: string
          id: string
          reported_id: string
          reporter_id: string
          requested_username: string | null
          resolution_note: string
          resolved_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attachment_paths?: string[]
          case_number?: never
          category: string
          created_at?: string
          details?: string
          id?: string
          reported_id: string
          reporter_id?: string
          requested_username?: string | null
          resolution_note?: string
          resolved_at?: string | null
          status?: string
        }
        Update: {
          attachment_paths?: string[]
          case_number?: never
          category?: string
          created_at?: string
          details?: string
          id?: string
          reported_id?: string
          reporter_id?: string
          requested_username?: string | null
          resolution_note?: string
          resolved_at?: string | null
          status?: string
        }
        Relationships: []
      }
      root_administrators: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "root_administrators_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      site_maintenance: {
        Row: {
          enabled: boolean
          expected_back: string | null
          id: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          expected_back?: string | null
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          enabled?: boolean
          expected_back?: string | null
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      slot_spins: {
        Row: {
          balance_after: number
          bet: number
          created_at: string
          id: string
          payout: number
          reels: string[]
          rescue_status: string | null
          spin_kind: string
          user_id: string
          won: boolean
        }
        ComputedFields: never
        Insert: {
          balance_after: number
          bet: number
          created_at?: string
          id?: string
          payout: number
          reels: string[]
          rescue_status?: string | null
          spin_kind?: string
          user_id: string
          won: boolean
        }
        Update: {
          balance_after?: number
          bet?: number
          created_at?: string
          id?: string
          payout?: number
          reels?: string[]
          rescue_status?: string | null
          spin_kind?: string
          user_id?: string
          won?: boolean
        }
        Relationships: []
      }
      staff_sessions: {
        Row: {
          created_at: string
          id: string
          last_activity: string
          panel: string
          revoked_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_activity?: string
          panel: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_activity?: string
          panel?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badges: {
        Row: {
          badge_id: string
          granted_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge_id: string
          granted_at?: string
          user_id: string
        }
        Update: {
          badge_id?: string
          granted_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_badge_id_fkey"
            columns: ["badge_id"]
            isOneToOne: false
            referencedRelation: "badges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_boost_allowances: {
        Row: {
          extra_boosts: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          extra_boosts?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          extra_boosts?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_boost_allowances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      username_requests: {
        Row: {
          created_at: string
          id: string
          reason: string
          requested_username: string
          reviewed_at: string | null
          reviewer_id: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reason?: string
          requested_username: string
          reviewed_at?: string | null
          reviewer_id?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          reason?: string
          requested_username?: string
          reviewed_at?: string | null
          reviewer_id?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "username_requests_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "username_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_chat_coins: {
        Args: { _kind: string; _message_id: string }
        Returns: Json
      }
      arcade_action: { Args: { _action: string; _bet?: number }; Returns: Json }
      arcade_debt_board: {
        Args: Record<PropertyKey, never>
        Returns: {
          debt: number
          user_id: string
          username: string
        }[]
      }
      arcade_open_ticket: {
        Args: { _amount: number; _ign: string; _kind: string; _subject: string }
        Returns: string
      }
      arcade_post_message: {
        Args: { _body: string; _paths?: string[]; _ticket: string }
        Returns: string
      }
      arcade_resolve_ticket: {
        Args: {
          _actor: string
          _complete: boolean
          _note: string
          _ticket: string
        }
        Returns: undefined
      }
      arcade_staff_reply: {
        Args: {
          _actor: string
          _body: string
          _paths: string[]
          _ticket: string
        }
        Returns: undefined
      }
      arcade_staff_upload_path: {
        Args: { _extension: string; _ticket: string }
        Returns: string
      }
      arcade_sync_debt_badge: { Args: { _uid: string }; Returns: undefined }
      assign_group_custom_role: {
        Args: { _gid: string; _member: string; _role: string }
        Returns: undefined
      }
      boost_group: { Args: { _gid: string }; Returns: undefined }
      boost_group_quantity: {
        Args: { _gid: string; _quantity: number }
        Returns: number
      }
      can_join_voice: { Args: { _topic: string }; Returns: boolean }
      can_upload_group_media: {
        Args: { _gid: string; _tier: number }
        Returns: boolean
      }
      check_email_ban: { Args: { _email: string }; Returns: Json }
      claim_arcade_ticket: { Args: { _ticket: string }; Returns: undefined }
      claim_moderator_invitation: {
        Args: { _email: string; _user: string }
        Returns: undefined
      }
      create_group: {
        Args: {
          _category: string
          _description: string
          _name: string
          _password: string
          _visibility: string
        }
        Returns: string
      }
      delete_chat_message: {
        Args: { _kind: string; _message_id: string }
        Returns: undefined
      }
      delete_group: {
        Args: { _confirm_name: string; _gid: string }
        Returns: undefined
      }
      delete_group_custom_role: {
        Args: { _gid: string; _role: string }
        Returns: undefined
      }
      delete_soundboard_clip: {
        Args: { _clip: string; _gid: string }
        Returns: undefined
      }
      deny_partner_request: { Args: { _request: string }; Returns: undefined }
      edit_chat_message: {
        Args: { _body: string; _kind: string; _message_id: string }
        Returns: undefined
      }
      end_my_staff_sessions: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      end_staff_session: { Args: { _session: string }; Returns: undefined }
      forward_chat_message: {
        Args: {
          _destination: string
          _source_kind: string
          _source_message_id: string
          _target_kind: string
        }
        Returns: string
      }
      get_group_invite: {
        Args: { _slug: string }
        Returns: {
          boost_count: number
          custom_id: string
          description: string
          has_password: boolean
          id: string
          invite_slug: string
          name: string
          visibility: string
        }[]
      }
      grant_application_moderator: {
        Args: { _application: string }
        Returns: undefined
      }
      group_add_member: {
        Args: { _gid: string; _username: string }
        Returns: undefined
      }
      group_has_password: { Args: { _gid: string }; Returns: boolean }
      group_moderate: {
        Args: { _action: string; _gid: string; _reason: string; _uid: string }
        Returns: undefined
      }
      group_role: { Args: { _gid: string; _uid: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      heartbeat_group_voice: { Args: { _gid: string }; Returns: undefined }
      heartbeat_staff_session: {
        Args: { _active: boolean; _session: string }
        Returns: string
      }
      is_group_member: {
        Args: { _gid: string; _uid: string }
        Returns: boolean
      }
      is_participant: { Args: { _cid: string; _uid: string }; Returns: boolean }
      is_restricted: { Args: { _uid: string }; Returns: boolean }
      is_root_admin: { Args: { _uid: string }; Returns: boolean }
      join_group: {
        Args: { _gid: string; _password: string }
        Returns: undefined
      }
      join_group_voice: { Args: { _gid: string }; Returns: string }
      leave_group: { Args: { _gid: string }; Returns: undefined }
      leave_group_voice: { Args: { _gid: string }; Returns: undefined }
      mark_announcement_read: { Args: { _id: string }; Returns: undefined }
      my_chip_balance: { Args: Record<PropertyKey, never>; Returns: number }
      my_moderation_status: { Args: Record<PropertyKey, never>; Returns: Json }
      next_unseen_announcement: {
        Args: Record<PropertyKey, never>
        Returns: {
          body: string
          created_at: string
          id: string
          title: string
        }[]
      }
      partner_rank: { Args: { _user: string }; Returns: number }
      pin_group_message: {
        Args: { _group: string; _message: string }
        Returns: undefined
      }
      place_partner_group: {
        Args: { _gid: string; _place: number; _request?: string }
        Returns: undefined
      }
      play_soundboard_clip: { Args: { _clip: string }; Returns: undefined }
      redeem_group_invite: {
        Args: { _password?: string; _slug: string }
        Returns: string
      }
      request_group_partner: { Args: { _gid: string }; Returns: string }
      review_moderator_application: {
        Args: { _application: string; _note: string; _status: string }
        Returns: undefined
      }
      review_username_request: {
        Args: { _approve: boolean; _request: string }
        Returns: undefined
      }
      ring_group: { Args: { _gid: string }; Returns: string }
      save_group_custom_role: {
        Args: { _color: string; _gid: string; _name: string; _role: string }
        Returns: string
      }
      save_moderator_setup: {
        Args: {
          _application: string
          _email: string
          _user?: string
          _username: string
        }
        Returns: string
      }
      save_soundboard_clip: {
        Args: { _gid: string; _name: string; _path: string }
        Returns: string
      }
      send_chat_coins: {
        Args: { _amount: number; _destination: string; _kind: string }
        Returns: string
      }
      send_chat_content: {
        Args: {
          _body: string
          _destination: string
          _gif_url: string
          _kind: string
          _paths: string[]
          _reply_to?: string
        }
        Returns: string
      }
      send_chat_images: {
        Args: {
          _body: string
          _destination: string
          _kind: string
          _paths: string[]
        }
        Returns: string
      }
      set_group_appearance: {
        Args: {
          _accent: string
          _badge: string
          _banner: string
          _gid: string
          _icon: string
        }
        Returns: undefined
      }
      set_group_perks: {
        Args: {
          _background: string
          _gid: string
          _slug: string
          _sound: string
        }
        Returns: undefined
      }
      set_group_sound_paths: {
        Args: { _entry: string; _exit: string; _gid: string }
        Returns: undefined
      }
      shares_space: { Args: { _a: string; _b: string }; Returns: boolean }
      site_access_allowed: { Args: { _uid: string }; Returns: boolean }
      spin_slots: { Args: { _bet: number }; Returns: Json }
      staff_has_permission: {
        Args: { _permission: string; _uid: string }
        Returns: boolean
      }
      staff_moderate: {
        Args: {
          _action: string
          _group?: string
          _hours?: number
          _reason: string
          _target: string
        }
        Returns: string
      }
      start_conversation: { Args: { _other: string }; Returns: string }
      start_staff_session: { Args: { _panel: string }; Returns: string }
      submit_moderator_application: {
        Args: {
          _age: number
          _availability: string
          _contact: string
          _experience: string
          _motivation: string
          _timezone: string
        }
        Returns: string
      }
      submit_username_request: {
        Args: { _reason: string; _username: string }
        Returns: string
      }
      take_nour_quiz: { Args: { _answers: number[] }; Returns: string }
      tombstone_banned_account: { Args: { _user: string }; Returns: number }
      unboost_group: { Args: { _gid: string }; Returns: undefined }
      unpin_group_message: {
        Args: { _group: string; _message: string }
        Returns: undefined
      }
      update_group: {
        Args: {
          _category: string
          _clear_password: boolean
          _description: string
          _gid: string
          _name: string
          _password: string
          _visibility: string
        }
        Returns: undefined
      }
      update_moderator_access: {
        Args: { _id: string; _permissions: string[]; _remove: boolean }
        Returns: undefined
      }
      username_available: { Args: { _username: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
