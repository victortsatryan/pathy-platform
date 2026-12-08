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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      ai_recommendations: {
        Row: {
          created_at: string
          focus_topics: NonNullable<Json>
          id: string
          next_steps: NonNullable<Json>
          source_id: string | null
          source_kind: string
          subject_id: string | null
          summary: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          focus_topics?: NonNullable<Json>
          id?: string
          next_steps?: NonNullable<Json>
          source_id?: string | null
          source_kind: string
          subject_id?: string | null
          summary: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          focus_topics?: NonNullable<Json>
          id?: string
          next_steps?: NonNullable<Json>
          source_id?: string | null
          source_kind?: string
          subject_id?: string | null
          summary?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_recommendations_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_request_logs: {
        Row: {
          created_at: string
          id: string
          ip_address: string | null
          prompt: string
          source: string
          subject: string | null
          tokens_used: number | null
          topic: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ip_address?: string | null
          prompt: string
          source: string
          subject?: string | null
          tokens_used?: number | null
          topic?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          ip_address?: string | null
          prompt?: string
          source?: string
          subject?: string | null
          tokens_used?: number | null
          topic?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      ai_response_cache: {
        Row: {
          created_at: string
          id: string
          normalized_prompt: string
          prompt_hash: string
          response_text: string
          subject: string | null
          topic: string | null
          updated_at: string
          usage_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          normalized_prompt: string
          prompt_hash: string
          response_text: string
          subject?: string | null
          topic?: string | null
          updated_at?: string
          usage_count?: number
        }
        Update: {
          created_at?: string
          id?: string
          normalized_prompt?: string
          prompt_hash?: string
          response_text?: string
          subject?: string | null
          topic?: string | null
          updated_at?: string
          usage_count?: number
        }
        Relationships: []
      }
      assistant_conversations: {
        Row: {
          created_at: string
          id: string
          last_message_at: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_message_at?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_message_at?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      assistant_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          role: string
          user_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "assistant_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_plan_suggestions: {
        Row: {
          action_type: string
          applied_at: string | null
          conversation_id: string | null
          created_at: string
          id: string
          message_id: string | null
          payload: NonNullable<Json>
          rationale: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          applied_at?: string | null
          conversation_id?: string | null
          created_at?: string
          id?: string
          message_id?: string | null
          payload?: NonNullable<Json>
          rationale?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          action_type?: string
          applied_at?: string | null
          conversation_id?: string | null
          created_at?: string
          id?: string
          message_id?: string | null
          payload?: NonNullable<Json>
          rationale?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_plan_suggestions_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "assistant_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistant_plan_suggestions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "assistant_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_events: {
        Row: {
          created_at: string
          description: string | null
          diagnostic_session_id: string | null
          duration_minutes: number
          event_date: string
          event_type: string
          id: string
          lesson_id: string | null
          start_time: string | null
          status: string
          student_profile_id: string
          subject_id: string | null
          title: string
          topic_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          diagnostic_session_id?: string | null
          duration_minutes?: number
          event_date: string
          event_type?: string
          id?: string
          lesson_id?: string | null
          start_time?: string | null
          status?: string
          student_profile_id: string
          subject_id?: string | null
          title: string
          topic_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          diagnostic_session_id?: string | null
          duration_minutes?: number
          event_date?: string
          event_type?: string
          id?: string
          lesson_id?: string | null
          start_time?: string | null
          status?: string
          student_profile_id?: string
          subject_id?: string | null
          title?: string
          topic_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_events_diagnostic_session_id_fkey"
            columns: ["diagnostic_session_id"]
            isOneToOne: false
            referencedRelation: "diagnostic_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      content_candidates: {
        Row: {
          admin_notes: string | null
          author_id: string
          contains: string[]
          content_kind: string
          content_text: string | null
          created_at: string
          description: string | null
          education_system: string | null
          file_path: string | null
          file_url: string | null
          grade: string | null
          id: string
          learning_objective_id: string | null
          level: string | null
          link_url: string | null
          material_type: string | null
          published_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          subject_id: string | null
          submitted_at: string | null
          subtopic_id: string | null
          title: string
          topic_id: string | null
          updated_at: string
          usefulness: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          author_id: string
          contains?: string[]
          content_kind?: string
          content_text?: string | null
          created_at?: string
          description?: string | null
          education_system?: string | null
          file_path?: string | null
          file_url?: string | null
          grade?: string | null
          id?: string
          learning_objective_id?: string | null
          level?: string | null
          link_url?: string | null
          material_type?: string | null
          published_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          subject_id?: string | null
          submitted_at?: string | null
          subtopic_id?: string | null
          title: string
          topic_id?: string | null
          updated_at?: string
          usefulness?: string | null
        }
        Update: {
          admin_notes?: string | null
          author_id?: string
          contains?: string[]
          content_kind?: string
          content_text?: string | null
          created_at?: string
          description?: string | null
          education_system?: string | null
          file_path?: string | null
          file_url?: string | null
          grade?: string | null
          id?: string
          learning_objective_id?: string | null
          level?: string | null
          link_url?: string | null
          material_type?: string | null
          published_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          subject_id?: string | null
          submitted_at?: string | null
          subtopic_id?: string | null
          title?: string
          topic_id?: string | null
          updated_at?: string
          usefulness?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "content_candidates_learning_objective_id_fkey"
            columns: ["learning_objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_candidates_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_candidates_subtopic_id_fkey"
            columns: ["subtopic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_candidates_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      content_import_logs: {
        Row: {
          created_at: string
          created_by: string | null
          created_count: number
          error_count: number
          errors: Json | null
          file_name: string | null
          id: string
          import_type: string
          skipped_count: number
          status: string
          total_rows: number
          updated_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          created_count?: number
          error_count?: number
          errors?: Json | null
          file_name?: string | null
          id?: string
          import_type: string
          skipped_count?: number
          status?: string
          total_rows?: number
          updated_count?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_count?: number
          error_count?: number
          errors?: Json | null
          file_name?: string | null
          id?: string
          import_type?: string
          skipped_count?: number
          status?: string
          total_rows?: number
          updated_count?: number
        }
        Relationships: []
      }
      content_imports: {
        Row: {
          error_log: Json | null
          filename: string | null
          id: string
          imported_at: string
          imported_by: string | null
          pcs_version: string | null
          rows_created: number
          rows_failed: number
          rows_updated: number
          status: string
          summary: Json | null
        }
        ComputedFields: never
        Insert: {
          error_log?: Json | null
          filename?: string | null
          id?: string
          imported_at?: string
          imported_by?: string | null
          pcs_version?: string | null
          rows_created?: number
          rows_failed?: number
          rows_updated?: number
          status?: string
          summary?: Json | null
        }
        Update: {
          error_log?: Json | null
          filename?: string | null
          id?: string
          imported_at?: string
          imported_by?: string | null
          pcs_version?: string | null
          rows_created?: number
          rows_failed?: number
          rows_updated?: number
          status?: string
          summary?: Json | null
        }
        Relationships: []
      }
      content_resources: {
        Row: {
          content_markdown: string | null
          created_at: string
          difficulty: Database["public"]["Enums"]["difficulty_level"]
          id: string
          is_published: boolean
          resource_type: Database["public"]["Enums"]["resource_type"]
          solution_text: string | null
          source_url: string | null
          subject_id: string
          tasks: NonNullable<Json>
          title: string
          topic_id: string | null
          updated_at: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          content_markdown?: string | null
          created_at?: string
          difficulty?: Database["public"]["Enums"]["difficulty_level"]
          id?: string
          is_published?: boolean
          resource_type: Database["public"]["Enums"]["resource_type"]
          solution_text?: string | null
          source_url?: string | null
          subject_id: string
          tasks?: NonNullable<Json>
          title: string
          topic_id?: string | null
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          content_markdown?: string | null
          created_at?: string
          difficulty?: Database["public"]["Enums"]["difficulty_level"]
          id?: string
          is_published?: boolean
          resource_type?: Database["public"]["Enums"]["resource_type"]
          solution_text?: string | null
          source_url?: string | null
          subject_id?: string
          tasks?: NonNullable<Json>
          title?: string
          topic_id?: string | null
          updated_at?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "content_resources_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_resources_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      content_sources: {
        Row: {
          base_url: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_approved: boolean
          license_note: string | null
          source_type: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_approved?: boolean
          license_note?: string | null
          source_type?: string
          title: string
          updated_at?: string
        }
        Update: {
          base_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_approved?: boolean
          license_note?: string | null
          source_type?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      curriculum_topic_aliases: {
        Row: {
          alias_normalized: string
          alias_text: string
          created_at: string
          is_approved: boolean
          origin: string
          subject_id: string
          topic_id: string
        }
        ComputedFields: never
        Insert: {
          alias_normalized: string
          alias_text: string
          created_at?: string
          is_approved?: boolean
          origin?: string
          subject_id: string
          topic_id: string
        }
        Update: {
          alias_normalized?: string
          alias_text?: string
          created_at?: string
          is_approved?: boolean
          origin?: string
          subject_id?: string
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "curriculum_topic_aliases_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "curriculum_topic_aliases_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      curriculum_topic_meta: {
        Row: {
          catalog_key: string
          created_at: string
          grade_bands: string[]
          review_status: string
          reviewed_at: string | null
          reviewer_id: string | null
          source_urls: string[]
          topic_id: string
        }
        ComputedFields: never
        Insert: {
          catalog_key: string
          created_at?: string
          grade_bands?: string[]
          review_status?: string
          reviewed_at?: string | null
          reviewer_id?: string | null
          source_urls?: string[]
          topic_id: string
        }
        Update: {
          catalog_key?: string
          created_at?: string
          grade_bands?: string[]
          review_status?: string
          reviewed_at?: string | null
          reviewer_id?: string | null
          source_urls?: string[]
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "curriculum_topic_meta_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: true
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnostic_answers: {
        Row: {
          checked_by: string
          created_at: string
          diagnostic_session_id: string
          id: string
          is_correct: boolean | null
          max_points: number
          mistake_description: string | null
          mistake_type: string | null
          points_awarded: number
          student_answer: string | null
          task_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checked_by?: string
          created_at?: string
          diagnostic_session_id: string
          id?: string
          is_correct?: boolean | null
          max_points?: number
          mistake_description?: string | null
          mistake_type?: string | null
          points_awarded?: number
          student_answer?: string | null
          task_id: string
          updated_at?: string
        }
        Update: {
          checked_by?: string
          created_at?: string
          diagnostic_session_id?: string
          id?: string
          is_correct?: boolean | null
          max_points?: number
          mistake_description?: string | null
          mistake_type?: string | null
          points_awarded?: number
          student_answer?: string | null
          task_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnostic_answers_diagnostic_session_id_fkey"
            columns: ["diagnostic_session_id"]
            isOneToOne: false
            referencedRelation: "diagnostic_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnostic_answers_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnostic_sessions: {
        Row: {
          ai_summary: string | null
          answers: NonNullable<Json>
          completed_at: string | null
          created_at: string
          diagnostic_test_id: string | null
          diagnostic_type: Database["public"]["Enums"]["diagnostic_type"]
          id: string
          max_score: number | null
          program_id: string | null
          recommendations: NonNullable<Json>
          scheduled_for: string | null
          score: number | null
          score_percent: number
          started_at: string
          status: string
          strengths: NonNullable<Json>
          student_profile_id: string | null
          student_subject_id: string | null
          subject_id: string
          summary: string | null
          updated_at: string
          user_id: string
          weaknesses: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          ai_summary?: string | null
          answers?: NonNullable<Json>
          completed_at?: string | null
          created_at?: string
          diagnostic_test_id?: string | null
          diagnostic_type: Database["public"]["Enums"]["diagnostic_type"]
          id?: string
          max_score?: number | null
          program_id?: string | null
          recommendations?: NonNullable<Json>
          scheduled_for?: string | null
          score?: number | null
          score_percent?: number
          started_at?: string
          status?: string
          strengths?: NonNullable<Json>
          student_profile_id?: string | null
          student_subject_id?: string | null
          subject_id: string
          summary?: string | null
          updated_at?: string
          user_id: string
          weaknesses?: NonNullable<Json>
        }
        Update: {
          ai_summary?: string | null
          answers?: NonNullable<Json>
          completed_at?: string | null
          created_at?: string
          diagnostic_test_id?: string | null
          diagnostic_type?: Database["public"]["Enums"]["diagnostic_type"]
          id?: string
          max_score?: number | null
          program_id?: string | null
          recommendations?: NonNullable<Json>
          scheduled_for?: string | null
          score?: number | null
          score_percent?: number
          started_at?: string
          status?: string
          strengths?: NonNullable<Json>
          student_profile_id?: string | null
          student_subject_id?: string | null
          subject_id?: string
          summary?: string | null
          updated_at?: string
          user_id?: string
          weaknesses?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "diagnostic_sessions_diagnostic_test_id_fkey"
            columns: ["diagnostic_test_id"]
            isOneToOne: false
            referencedRelation: "diagnostic_tests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnostic_sessions_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "subject_programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnostic_sessions_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnostic_sessions_student_subject_id_fkey"
            columns: ["student_subject_id"]
            isOneToOne: false
            referencedRelation: "student_subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnostic_sessions_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnostic_test_tasks: {
        Row: {
          created_at: string
          diagnostic_test_id: string
          id: string
          order_index: number
          points: number
          task_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          diagnostic_test_id: string
          id?: string
          order_index?: number
          points?: number
          task_id: string
        }
        Update: {
          created_at?: string
          diagnostic_test_id?: string
          id?: string
          order_index?: number
          points?: number
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnostic_test_tasks_diagnostic_test_id_fkey"
            columns: ["diagnostic_test_id"]
            isOneToOne: false
            referencedRelation: "diagnostic_tests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnostic_test_tasks_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnostic_tests: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          diagnostic_type: string
          duration_minutes: number | null
          id: string
          is_public: boolean
          pcs_key: string | null
          program_id: string | null
          source_name: string | null
          source_url: string | null
          subject_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          diagnostic_type?: string
          duration_minutes?: number | null
          id?: string
          is_public?: boolean
          pcs_key?: string | null
          program_id?: string | null
          source_name?: string | null
          source_url?: string | null
          subject_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          diagnostic_type?: string
          duration_minutes?: number | null
          id?: string
          is_public?: boolean
          pcs_key?: string | null
          program_id?: string | null
          source_name?: string | null
          source_url?: string | null
          subject_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnostic_tests_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "subject_programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnostic_tests_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnostic_topic_results: {
        Row: {
          correct_count: number
          created_at: string
          detected_weaknesses: string | null
          diagnostic_session_id: string
          id: string
          max_score: number
          score: number
          score_percent: number
          student_profile_id: string
          subject_id: string
          topic_id: string
          updated_at: string
          wrong_count: number
        }
        ComputedFields: never
        Insert: {
          correct_count?: number
          created_at?: string
          detected_weaknesses?: string | null
          diagnostic_session_id: string
          id?: string
          max_score?: number
          score?: number
          score_percent?: number
          student_profile_id: string
          subject_id: string
          topic_id: string
          updated_at?: string
          wrong_count?: number
        }
        Update: {
          correct_count?: number
          created_at?: string
          detected_weaknesses?: string | null
          diagnostic_session_id?: string
          id?: string
          max_score?: number
          score?: number
          score_percent?: number
          student_profile_id?: string
          subject_id?: string
          topic_id?: string
          updated_at?: string
          wrong_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "diagnostic_topic_results_diagnostic_session_id_fkey"
            columns: ["diagnostic_session_id"]
            isOneToOne: false
            referencedRelation: "diagnostic_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnostic_topic_results_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnostic_topic_results_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnostic_topic_results_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      external_diagnostic_results: {
        Row: {
          attachment_kind: string | null
          attachment_url: string | null
          created_at: string
          id: string
          max_score: number | null
          notes: string | null
          raw_text: string | null
          score: number | null
          score_percent: number | null
          source_name: string
          source_url: string | null
          strong_topics: NonNullable<Json>
          subject_id: string
          taken_on: string
          task_details: NonNullable<Json>
          updated_at: string
          user_id: string
          weak_topics: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          attachment_kind?: string | null
          attachment_url?: string | null
          created_at?: string
          id?: string
          max_score?: number | null
          notes?: string | null
          raw_text?: string | null
          score?: number | null
          score_percent?: number | null
          source_name: string
          source_url?: string | null
          strong_topics?: NonNullable<Json>
          subject_id: string
          taken_on?: string
          task_details?: NonNullable<Json>
          updated_at?: string
          user_id: string
          weak_topics?: NonNullable<Json>
        }
        Update: {
          attachment_kind?: string | null
          attachment_url?: string | null
          created_at?: string
          id?: string
          max_score?: number | null
          notes?: string | null
          raw_text?: string | null
          score?: number | null
          score_percent?: number | null
          source_name?: string
          source_url?: string | null
          strong_topics?: NonNullable<Json>
          subject_id?: string
          taken_on?: string
          task_details?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          weak_topics?: NonNullable<Json>
        }
        Relationships: []
      }
      extractor_job_units: {
        Row: {
          created_at: string
          id: string
          job_id: string
          material_id: string | null
          position: number
          publish_error: string | null
          publish_state: string
          raw: NonNullable<Json>
          review_choice: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_text: string | null
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          job_id: string
          material_id?: string | null
          position: number
          publish_error?: string | null
          publish_state?: string
          raw: NonNullable<Json>
          review_choice?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewed_text?: string | null
          unit_id: string
        }
        Update: {
          created_at?: string
          id?: string
          job_id?: string
          material_id?: string | null
          position?: number
          publish_error?: string | null
          publish_state?: string
          raw?: NonNullable<Json>
          review_choice?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewed_text?: string | null
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "extractor_job_units_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "extractor_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      extractor_jobs: {
        Row: {
          attempts: number
          author: string | null
          created_at: string
          created_by: string
          error: string | null
          external_job_id: string | null
          file_name: string
          file_sha256: string
          id: string
          mime_type: string | null
          parent_job_id: string | null
          progress: number
          publish_report: Json | null
          result: Json | null
          result_next_offset: number | null
          result_summary: Json | null
          result_total_units: number | null
          revision: number
          rights_basis: string
          size_bytes: number
          stage: string | null
          status: string
          storage_path: string
          subject_id: string | null
          unit_decisions: NonNullable<Json>
          updated_at: string
          worker_rule_version: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          author?: string | null
          created_at?: string
          created_by: string
          error?: string | null
          external_job_id?: string | null
          file_name: string
          file_sha256: string
          id?: string
          mime_type?: string | null
          parent_job_id?: string | null
          progress?: number
          publish_report?: Json | null
          result?: Json | null
          result_next_offset?: number | null
          result_summary?: Json | null
          result_total_units?: number | null
          revision?: number
          rights_basis?: string
          size_bytes: number
          stage?: string | null
          status?: string
          storage_path: string
          subject_id?: string | null
          unit_decisions?: NonNullable<Json>
          updated_at?: string
          worker_rule_version?: string | null
        }
        Update: {
          attempts?: number
          author?: string | null
          created_at?: string
          created_by?: string
          error?: string | null
          external_job_id?: string | null
          file_name?: string
          file_sha256?: string
          id?: string
          mime_type?: string | null
          parent_job_id?: string | null
          progress?: number
          publish_report?: Json | null
          result?: Json | null
          result_next_offset?: number | null
          result_summary?: Json | null
          result_total_units?: number | null
          revision?: number
          rights_basis?: string
          size_bytes?: number
          stage?: string | null
          status?: string
          storage_path?: string
          subject_id?: string | null
          unit_decisions?: NonNullable<Json>
          updated_at?: string
          worker_rule_version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "extractor_jobs_parent_job_id_fkey"
            columns: ["parent_job_id"]
            isOneToOne: false
            referencedRelation: "extractor_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      extractor_review_decisions: {
        Row: {
          choice: string
          created_at: string
          custom_text: string | null
          decision_id: string
          queue_revision: string
          source_anchor_sha256: string
          source_sha256: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          choice: string
          created_at?: string
          custom_text?: string | null
          decision_id: string
          queue_revision: string
          source_anchor_sha256: string
          source_sha256: string
          updated_at?: string
        }
        Update: {
          choice?: string
          created_at?: string
          custom_text?: string | null
          decision_id?: string
          queue_revision?: string
          source_anchor_sha256?: string
          source_sha256?: string
          updated_at?: string
        }
        Relationships: []
      }
      extractor_staging_units: {
        Row: {
          content_text: string
          imported_at: string
          imported_by: string
          is_public: boolean
          kind: string
          payload: NonNullable<Json>
          payload_sha256: string
          source_pages: NonNullable<Json>
          source_sha256: string
          status: string
          title: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          content_text: string
          imported_at?: string
          imported_by: string
          is_public?: boolean
          kind: string
          payload: NonNullable<Json>
          payload_sha256: string
          source_pages: NonNullable<Json>
          source_sha256: string
          status?: string
          title: string
          unit_id: string
        }
        Update: {
          content_text?: string
          imported_at?: string
          imported_by?: string
          is_public?: boolean
          kind?: string
          payload?: NonNullable<Json>
          payload_sha256?: string
          source_pages?: NonNullable<Json>
          source_sha256?: string
          status?: string
          title?: string
          unit_id?: string
        }
        Relationships: []
      }
      learning_objectives: {
        Row: {
          algorithm: string | null
          created_at: string
          created_by: string | null
          description: string | null
          difficulty: number
          id: string
          is_public: boolean
          objective_type: string
          pcs_key: string | null
          pcs_version: string | null
          sort_order: number
          source_json: Json | null
          status: string
          theory: string | null
          title: string
          topic_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          algorithm?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          difficulty?: number
          id?: string
          is_public?: boolean
          objective_type?: string
          pcs_key?: string | null
          pcs_version?: string | null
          sort_order?: number
          source_json?: Json | null
          status?: string
          theory?: string | null
          title: string
          topic_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          algorithm?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          difficulty?: number
          id?: string
          is_public?: boolean
          objective_type?: string
          pcs_key?: string | null
          pcs_version?: string | null
          sort_order?: number
          source_json?: Json | null
          status?: string
          theory?: string | null
          title?: string
          topic_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "learning_objectives_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_path_items: {
        Row: {
          created_at: string
          description: string | null
          duration_minutes: number
          id: string
          learning_objective_id: string | null
          learning_path_id: string
          order_index: number
          planned_date: string | null
          priority: number
          program_id: string | null
          status: string
          student_profile_id: string
          subject_id: string
          title: string
          topic_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          learning_objective_id?: string | null
          learning_path_id: string
          order_index?: number
          planned_date?: string | null
          priority?: number
          program_id?: string | null
          status?: string
          student_profile_id: string
          subject_id: string
          title: string
          topic_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          learning_objective_id?: string | null
          learning_path_id?: string
          order_index?: number
          planned_date?: string | null
          priority?: number
          program_id?: string | null
          status?: string
          student_profile_id?: string
          subject_id?: string
          title?: string
          topic_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_path_items_learning_objective_id_fkey"
            columns: ["learning_objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_path_items_learning_path_id_fkey"
            columns: ["learning_path_id"]
            isOneToOne: false
            referencedRelation: "learning_paths"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_path_items_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "subject_programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_path_items_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_path_items_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_path_items_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_paths: {
        Row: {
          created_at: string
          description: string | null
          end_date: string | null
          generated_by: string
          goal: string | null
          id: string
          start_date: string | null
          status: string
          student_profile_id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          end_date?: string | null
          generated_by?: string
          goal?: string | null
          id?: string
          start_date?: string | null
          status?: string
          student_profile_id: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          end_date?: string | null
          generated_by?: string
          goal?: string | null
          id?: string
          start_date?: string | null
          status?: string
          student_profile_id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_paths_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_sources: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_published: boolean
          provider: string
          sort_order: number
          source_kind: string
          subject_id: string | null
          title: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_published?: boolean
          provider: string
          sort_order?: number
          source_kind: string
          subject_id?: string | null
          title: string
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_published?: boolean
          provider?: string
          sort_order?: number
          source_kind?: string
          subject_id?: string | null
          title?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_sources_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_materials: {
        Row: {
          created_at: string
          id: string
          is_required: boolean
          lesson_id: string
          material_id: string
          order_index: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_required?: boolean
          lesson_id: string
          material_id: string
          order_index?: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_required?: boolean
          lesson_id?: string
          material_id?: string
          order_index?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_materials_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_materials_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_overrides: {
        Row: {
          created_at: string
          difficulty: string | null
          id: string
          lesson_date: string | null
          lesson_key: string
          slot_number: number | null
          status: string | null
          tasks: NonNullable<Json>
          teacher_note: string | null
          theory_markdown: string | null
          title: string | null
          topic: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          difficulty?: string | null
          id?: string
          lesson_date?: string | null
          lesson_key: string
          slot_number?: number | null
          status?: string | null
          tasks?: NonNullable<Json>
          teacher_note?: string | null
          theory_markdown?: string | null
          title?: string | null
          topic?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          difficulty?: string | null
          id?: string
          lesson_date?: string | null
          lesson_key?: string
          slot_number?: number | null
          status?: string | null
          tasks?: NonNullable<Json>
          teacher_note?: string | null
          theory_markdown?: string | null
          title?: string | null
          topic?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      lesson_resources: {
        Row: {
          block_kind: string
          block_title: string
          block_url: string
          created_at: string
          id: string
          lesson_id: string
          note: string | null
          sort_order: number
          source_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          block_kind: string
          block_title: string
          block_url: string
          created_at?: string
          id?: string
          lesson_id: string
          note?: string | null
          sort_order?: number
          source_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          block_kind?: string
          block_title?: string
          block_url?: string
          created_at?: string
          id?: string
          lesson_id?: string
          note?: string | null
          sort_order?: number
          source_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_resources_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_resources_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "learning_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_results: {
        Row: {
          ai_recommendation: string | null
          completed_tasks: number
          correct_tasks: number
          created_at: string
          id: string
          lesson_id: string
          max_score: number
          score: number
          score_percent: number
          student_profile_id: string
          summary: string | null
          updated_at: string
          user_id: string
          wrong_tasks: number
        }
        ComputedFields: never
        Insert: {
          ai_recommendation?: string | null
          completed_tasks?: number
          correct_tasks?: number
          created_at?: string
          id?: string
          lesson_id: string
          max_score?: number
          score?: number
          score_percent?: number
          student_profile_id: string
          summary?: string | null
          updated_at?: string
          user_id: string
          wrong_tasks?: number
        }
        Update: {
          ai_recommendation?: string | null
          completed_tasks?: number
          correct_tasks?: number
          created_at?: string
          id?: string
          lesson_id?: string
          max_score?: number
          score?: number
          score_percent?: number
          student_profile_id?: string
          summary?: string | null
          updated_at?: string
          user_id?: string
          wrong_tasks?: number
        }
        Relationships: [
          {
            foreignKeyName: "lesson_results_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: true
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_results_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_tasks: {
        Row: {
          created_at: string
          id: string
          is_required: boolean
          lesson_id: string
          order_index: number
          points: number
          task_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_required?: boolean
          lesson_id: string
          order_index?: number
          points?: number
          task_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_required?: boolean
          lesson_id?: string
          order_index?: number
          points?: number
          task_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_tasks_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_tasks_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons: {
        Row: {
          ai_feedback: string | null
          ai_summary: string | null
          created_at: string
          description: string | null
          difficulty: Database["public"]["Enums"]["difficulty_level"]
          duration_minutes: number | null
          goal: string | null
          id: string
          learning_objective_id: string | null
          learning_path_id: string | null
          learning_path_item_id: string | null
          lesson_date: string
          plan_id: string | null
          program_id: string | null
          slot_number: number | null
          start_time: string | null
          status: Database["public"]["Enums"]["lesson_status"]
          student_profile_id: string | null
          subject_id: string
          tasks: NonNullable<Json>
          teacher_note: string | null
          theory_markdown: string | null
          title: string
          topic_id: string | null
          updated_at: string
          user_id: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          ai_feedback?: string | null
          ai_summary?: string | null
          created_at?: string
          description?: string | null
          difficulty?: Database["public"]["Enums"]["difficulty_level"]
          duration_minutes?: number | null
          goal?: string | null
          id?: string
          learning_objective_id?: string | null
          learning_path_id?: string | null
          learning_path_item_id?: string | null
          lesson_date: string
          plan_id?: string | null
          program_id?: string | null
          slot_number?: number | null
          start_time?: string | null
          status?: Database["public"]["Enums"]["lesson_status"]
          student_profile_id?: string | null
          subject_id: string
          tasks?: NonNullable<Json>
          teacher_note?: string | null
          theory_markdown?: string | null
          title: string
          topic_id?: string | null
          updated_at?: string
          user_id: string
          video_url?: string | null
        }
        Update: {
          ai_feedback?: string | null
          ai_summary?: string | null
          created_at?: string
          description?: string | null
          difficulty?: Database["public"]["Enums"]["difficulty_level"]
          duration_minutes?: number | null
          goal?: string | null
          id?: string
          learning_objective_id?: string | null
          learning_path_id?: string | null
          learning_path_item_id?: string | null
          lesson_date?: string
          plan_id?: string | null
          program_id?: string | null
          slot_number?: number | null
          start_time?: string | null
          status?: Database["public"]["Enums"]["lesson_status"]
          student_profile_id?: string | null
          subject_id?: string
          tasks?: NonNullable<Json>
          teacher_note?: string | null
          theory_markdown?: string | null
          title?: string
          topic_id?: string | null
          updated_at?: string
          user_id?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lessons_learning_objective_id_fkey"
            columns: ["learning_objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_learning_path_id_fkey"
            columns: ["learning_path_id"]
            isOneToOne: false
            referencedRelation: "learning_paths"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_learning_path_item_id_fkey"
            columns: ["learning_path_item_id"]
            isOneToOne: false
            referencedRelation: "learning_path_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "study_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "subject_programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      lo_diagnostic_settings: {
        Row: {
          created_at: string
          difficulty_curve: Json | null
          id: string
          learning_objective_id: string
          mastery_threshold: number
          min_tasks: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          difficulty_curve?: Json | null
          id?: string
          learning_objective_id: string
          mastery_threshold?: number
          min_tasks?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          difficulty_curve?: Json | null
          id?: string
          learning_objective_id?: string
          mastery_threshold?: number
          min_tasks?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lo_diagnostic_settings_learning_objective_id_fkey"
            columns: ["learning_objective_id"]
            isOneToOne: true
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
        ]
      }
      lo_examples: {
        Row: {
          created_at: string
          id: string
          learning_objective_id: string
          order_index: number
          solution: string | null
          statement: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          learning_objective_id: string
          order_index?: number
          solution?: string | null
          statement: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          learning_objective_id?: string
          order_index?: number
          solution?: string | null
          statement?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lo_examples_learning_objective_id_fkey"
            columns: ["learning_objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
        ]
      }
      lo_sources: {
        Row: {
          citation: string | null
          created_at: string
          id: string
          learning_objective_id: string
          license: string | null
          name: string
          order_index: number
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          citation?: string | null
          created_at?: string
          id?: string
          learning_objective_id: string
          license?: string | null
          name: string
          order_index?: number
          updated_at?: string
          url?: string | null
        }
        Update: {
          citation?: string | null
          created_at?: string
          id?: string
          learning_objective_id?: string
          license?: string | null
          name?: string
          order_index?: number
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lo_sources_learning_objective_id_fkey"
            columns: ["learning_objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
        ]
      }
      material_tags: {
        Row: {
          created_at: string
          id: string
          material_id: string
          tag: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          material_id: string
          tag: string
        }
        Update: {
          created_at?: string
          id?: string
          material_id?: string
          tag?: string
        }
        Relationships: [
          {
            foreignKeyName: "material_tags_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["id"]
          },
        ]
      }
      material_topic_links: {
        Row: {
          link_source: string
          link_type: string
          linked_at: string
          linked_by: string | null
          material_id: string
          topic_id: string
        }
        ComputedFields: never
        Insert: {
          link_source?: string
          link_type?: string
          linked_at?: string
          linked_by?: string | null
          material_id: string
          topic_id: string
        }
        Update: {
          link_source?: string
          link_type?: string
          linked_at?: string
          linked_by?: string | null
          material_id?: string
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "material_topic_links_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_topic_links_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      materials: {
        Row: {
          content_text: string | null
          created_at: string
          created_by: string | null
          description: string | null
          difficulty: number
          estimated_time_minutes: number | null
          extractor_metadata: Json | null
          file_url: string | null
          grade: string | null
          id: string
          image_url: string | null
          is_public: boolean
          language: string
          learning_objective_id: string | null
          license_note: string | null
          license_type: string | null
          material_type: string
          program_id: string | null
          source_name: string | null
          source_url: string | null
          status: string
          subject_id: string
          title: string
          topic_id: string | null
          updated_at: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          content_text?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          difficulty?: number
          estimated_time_minutes?: number | null
          extractor_metadata?: Json | null
          file_url?: string | null
          grade?: string | null
          id?: string
          image_url?: string | null
          is_public?: boolean
          language?: string
          learning_objective_id?: string | null
          license_note?: string | null
          license_type?: string | null
          material_type: string
          program_id?: string | null
          source_name?: string | null
          source_url?: string | null
          status?: string
          subject_id: string
          title: string
          topic_id?: string | null
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          content_text?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          difficulty?: number
          estimated_time_minutes?: number | null
          extractor_metadata?: Json | null
          file_url?: string | null
          grade?: string | null
          id?: string
          image_url?: string | null
          is_public?: boolean
          language?: string
          learning_objective_id?: string | null
          license_note?: string | null
          license_type?: string | null
          material_type?: string
          program_id?: string | null
          source_name?: string | null
          source_url?: string | null
          status?: string
          subject_id?: string
          title?: string
          topic_id?: string | null
          updated_at?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "materials_learning_objective_id_fkey"
            columns: ["learning_objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "materials_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "subject_programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "materials_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "materials_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          exam_year: number | null
          first_name: string | null
          grade: number | null
          id: string
          last_name: string | null
          onboarding_completed: boolean
          program: string | null
          role: Database["public"]["Enums"]["user_role"] | null
          subjects: string[]
          target_grade: number | null
          target_score: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          exam_year?: number | null
          first_name?: string | null
          grade?: number | null
          id?: string
          last_name?: string | null
          onboarding_completed?: boolean
          program?: string | null
          role?: Database["public"]["Enums"]["user_role"] | null
          subjects?: string[]
          target_grade?: number | null
          target_score?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          exam_year?: number | null
          first_name?: string | null
          grade?: number | null
          id?: string
          last_name?: string | null
          onboarding_completed?: boolean
          program?: string | null
          role?: Database["public"]["Enums"]["user_role"] | null
          subjects?: string[]
          target_grade?: number | null
          target_score?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      program_topics: {
        Row: {
          created_at: string
          id: string
          program_id: string
          required: boolean
          sort_order: number
          topic_id: string
          updated_at: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          program_id: string
          required?: boolean
          sort_order?: number
          topic_id: string
          updated_at?: string
          weight?: number
        }
        Update: {
          created_at?: string
          id?: string
          program_id?: string
          required?: boolean
          sort_order?: number
          topic_id?: string
          updated_at?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "program_topics_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "subject_programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_topics_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      student_mistakes: {
        Row: {
          created_at: string
          id: string
          mistake_description: string | null
          mistake_type: string
          source: string | null
          student_profile_id: string
          subject_id: string | null
          task_id: string | null
          topic_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          mistake_description?: string | null
          mistake_type: string
          source?: string | null
          student_profile_id: string
          subject_id?: string | null
          task_id?: string | null
          topic_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          mistake_description?: string | null
          mistake_type?: string
          source?: string | null
          student_profile_id?: string
          subject_id?: string | null
          task_id?: string | null
          topic_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_mistakes_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_mistakes_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_mistakes_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      student_profiles: {
        Row: {
          age: number | null
          available_time: string | null
          country: string | null
          created_at: string
          custom_learning_barrier: string | null
          custom_learning_goal: string | null
          display_name: string | null
          education_system: string | null
          grade: string | null
          id: string
          language: string
          learning_barriers: string[] | null
          learning_goal: string | null
          learning_goals: string[] | null
          onboarding_completed: boolean
          onboarding_completed_at: string | null
          onboarding_summary: string | null
          preferred_intensity: string | null
          self_assessment: string | null
          target_date: string | null
          target_exam: string | null
          target_program: string | null
          target_score: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          age?: number | null
          available_time?: string | null
          country?: string | null
          created_at?: string
          custom_learning_barrier?: string | null
          custom_learning_goal?: string | null
          display_name?: string | null
          education_system?: string | null
          grade?: string | null
          id?: string
          language?: string
          learning_barriers?: string[] | null
          learning_goal?: string | null
          learning_goals?: string[] | null
          onboarding_completed?: boolean
          onboarding_completed_at?: string | null
          onboarding_summary?: string | null
          preferred_intensity?: string | null
          self_assessment?: string | null
          target_date?: string | null
          target_exam?: string | null
          target_program?: string | null
          target_score?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          age?: number | null
          available_time?: string | null
          country?: string | null
          created_at?: string
          custom_learning_barrier?: string | null
          custom_learning_goal?: string | null
          display_name?: string | null
          education_system?: string | null
          grade?: string | null
          id?: string
          language?: string
          learning_barriers?: string[] | null
          learning_goal?: string | null
          learning_goals?: string[] | null
          onboarding_completed?: boolean
          onboarding_completed_at?: string | null
          onboarding_summary?: string | null
          preferred_intensity?: string | null
          self_assessment?: string | null
          target_date?: string | null
          target_exam?: string | null
          target_program?: string | null
          target_score?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      student_progress_history: {
        Row: {
          created_at: string
          delta: number | null
          id: string
          new_score: number
          note: string | null
          old_score: number
          source: string
          source_ref_id: string | null
          student_profile_id: string
          subject_id: string | null
          topic_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delta?: never
          id?: string
          new_score?: number
          note?: string | null
          old_score?: number
          source: string
          source_ref_id?: string | null
          student_profile_id: string
          subject_id?: string | null
          topic_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          delta?: never
          id?: string
          new_score?: number
          note?: string | null
          old_score?: number
          source?: string
          source_ref_id?: string | null
          student_profile_id?: string
          subject_id?: string | null
          topic_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_progress_history_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_progress_history_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_progress_history_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      student_subjects: {
        Row: {
          created_at: string
          goal: string | null
          id: string
          program_id: string | null
          started_at: string | null
          status: string
          student_profile_id: string
          subject_id: string
          target_level: string | null
          target_score: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          goal?: string | null
          id?: string
          program_id?: string | null
          started_at?: string | null
          status?: string
          student_profile_id: string
          subject_id: string
          target_level?: string | null
          target_score?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          goal?: string | null
          id?: string
          program_id?: string | null
          started_at?: string | null
          status?: string
          student_profile_id?: string
          subject_id?: string
          target_level?: string | null
          target_score?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_subjects_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "subject_programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_subjects_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_subjects_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      student_topic_progress: {
        Row: {
          attempts_count: number
          confidence_level: number | null
          created_at: string
          diagnostic_score: number | null
          id: string
          last_activity_at: string | null
          mastery_score: number
          mistakes_count: number
          practice_score: number | null
          program_id: string | null
          status: string
          student_profile_id: string
          subject_id: string
          topic_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts_count?: number
          confidence_level?: number | null
          created_at?: string
          diagnostic_score?: number | null
          id?: string
          last_activity_at?: string | null
          mastery_score?: number
          mistakes_count?: number
          practice_score?: number | null
          program_id?: string | null
          status?: string
          student_profile_id: string
          subject_id: string
          topic_id: string
          updated_at?: string
        }
        Update: {
          attempts_count?: number
          confidence_level?: number | null
          created_at?: string
          diagnostic_score?: number | null
          id?: string
          last_activity_at?: string | null
          mastery_score?: number
          mistakes_count?: number
          practice_score?: number | null
          program_id?: string | null
          status?: string
          student_profile_id?: string
          subject_id?: string
          topic_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_topic_progress_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "subject_programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_topic_progress_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_topic_progress_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_topic_progress_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          created_at: string
          first_name: string
          grade: number | null
          id: string
          last_name: string | null
          notes: string | null
          subjects: string[]
          teacher_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          first_name: string
          grade?: number | null
          id?: string
          last_name?: string | null
          notes?: string | null
          subjects?: string[]
          teacher_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          first_name?: string
          grade?: number | null
          id?: string
          last_name?: string | null
          notes?: string | null
          subjects?: string[]
          teacher_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      study_plans: {
        Row: {
          created_at: string
          generated_by_ai: boolean
          id: string
          metadata: NonNullable<Json>
          period_end: string
          period_start: string
          plan_summary: string | null
          sessions_per_day: number
          title: string
          updated_at: string
          user_id: string
          weekly_rest_day: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          generated_by_ai?: boolean
          id?: string
          metadata?: NonNullable<Json>
          period_end: string
          period_start: string
          plan_summary?: string | null
          sessions_per_day?: number
          title?: string
          updated_at?: string
          user_id: string
          weekly_rest_day?: number
        }
        Update: {
          created_at?: string
          generated_by_ai?: boolean
          id?: string
          metadata?: NonNullable<Json>
          period_end?: string
          period_start?: string
          plan_summary?: string | null
          sessions_per_day?: number
          title?: string
          updated_at?: string
          user_id?: string
          weekly_rest_day?: number
        }
        Relationships: []
      }
      subject_programs: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          exam_type: string | null
          grade: string | null
          id: string
          is_public: boolean
          language: string
          pcs_key: string | null
          program_type: string
          slug: string | null
          sort_order: number
          standard: string | null
          subject_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          exam_type?: string | null
          grade?: string | null
          id?: string
          is_public?: boolean
          language?: string
          pcs_key?: string | null
          program_type?: string
          slug?: string | null
          sort_order?: number
          standard?: string | null
          subject_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          exam_type?: string | null
          grade?: string | null
          id?: string
          is_public?: boolean
          language?: string
          pcs_key?: string | null
          program_type?: string
          slug?: string | null
          sort_order?: number
          standard?: string | null
          subject_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subject_programs_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: {
          category: string | null
          color_token: string | null
          created_at: string
          created_by: string | null
          description: string | null
          exam_code: string | null
          exam_type: string | null
          id: string
          is_public: boolean
          is_school_subject: boolean
          language: string
          name: string
          pcs_key: string | null
          slug: string
          sort_order: number
          subject_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          color_token?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          exam_code?: string | null
          exam_type?: string | null
          id?: string
          is_public?: boolean
          is_school_subject?: boolean
          language?: string
          name: string
          pcs_key?: string | null
          slug: string
          sort_order?: number
          subject_type?: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          color_token?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          exam_code?: string | null
          exam_type?: string | null
          id?: string
          is_public?: boolean
          is_school_subject?: boolean
          language?: string
          name?: string
          pcs_key?: string | null
          slug?: string
          sort_order?: number
          subject_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      task_attempts: {
        Row: {
          checked_by: string
          correct_answer: Json | null
          created_at: string
          diagnostic_session_id: string | null
          feedback: string | null
          id: string
          is_correct: boolean | null
          learning_objective_id: string | null
          lesson_id: string | null
          max_points: number
          mistake_description: string | null
          mistake_type: string | null
          points_awarded: number
          prompt_snapshot: string | null
          score: number | null
          student_answer: Json | null
          student_profile_id: string | null
          subject_id: string
          submitted_at: string
          task_id: string | null
          task_key: string
          topic_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          checked_by?: string
          correct_answer?: Json | null
          created_at?: string
          diagnostic_session_id?: string | null
          feedback?: string | null
          id?: string
          is_correct?: boolean | null
          learning_objective_id?: string | null
          lesson_id?: string | null
          max_points?: number
          mistake_description?: string | null
          mistake_type?: string | null
          points_awarded?: number
          prompt_snapshot?: string | null
          score?: number | null
          student_answer?: Json | null
          student_profile_id?: string | null
          subject_id: string
          submitted_at?: string
          task_id?: string | null
          task_key: string
          topic_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          checked_by?: string
          correct_answer?: Json | null
          created_at?: string
          diagnostic_session_id?: string | null
          feedback?: string | null
          id?: string
          is_correct?: boolean | null
          learning_objective_id?: string | null
          lesson_id?: string | null
          max_points?: number
          mistake_description?: string | null
          mistake_type?: string | null
          points_awarded?: number
          prompt_snapshot?: string | null
          score?: number | null
          student_answer?: Json | null
          student_profile_id?: string | null
          subject_id?: string
          submitted_at?: string
          task_id?: string | null
          task_key?: string
          topic_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_attempts_diagnostic_session_id_fkey"
            columns: ["diagnostic_session_id"]
            isOneToOne: false
            referencedRelation: "diagnostic_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_attempts_learning_objective_id_fkey"
            columns: ["learning_objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_attempts_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_attempts_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_attempts_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_attempts_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_attempts_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      task_patterns: {
        Row: {
          answer_schema: Json | null
          created_at: string
          difficulty: number
          hints: Json | null
          id: string
          learning_objective_id: string
          order_index: number
          pattern_key: string | null
          statement_template: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer_schema?: Json | null
          created_at?: string
          difficulty?: number
          hints?: Json | null
          id?: string
          learning_objective_id: string
          order_index?: number
          pattern_key?: string | null
          statement_template: string
          updated_at?: string
        }
        Update: {
          answer_schema?: Json | null
          created_at?: string
          difficulty?: number
          hints?: Json | null
          id?: string
          learning_objective_id?: string
          order_index?: number
          pattern_key?: string | null
          statement_template?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_patterns_learning_objective_id_fkey"
            columns: ["learning_objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
        ]
      }
      task_solutions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          solution_steps: Json | null
          solution_text: string | null
          task_id: string
          updated_at: string
          video_solution_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          solution_steps?: Json | null
          solution_text?: string | null
          task_id: string
          updated_at?: string
          video_solution_url?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          solution_steps?: Json | null
          solution_text?: string | null
          task_id?: string
          updated_at?: string
          video_solution_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "task_solutions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          answer_type: string
          correct_answer: Json | null
          created_at: string
          difficulty: Database["public"]["Enums"]["difficulty_level"]
          estimated_time_minutes: number | null
          exam_section: string | null
          exam_task_number: number | null
          explanation: string | null
          id: string
          is_published: boolean
          learning_objective_id: string | null
          options: NonNullable<Json>
          program_id: string | null
          prompt: string
          source_name: string | null
          source_url: string | null
          subject_id: string
          tags: string[]
          task_key: string
          task_type: string | null
          title: string | null
          topic_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer_type?: string
          correct_answer?: Json | null
          created_at?: string
          difficulty?: Database["public"]["Enums"]["difficulty_level"]
          estimated_time_minutes?: number | null
          exam_section?: string | null
          exam_task_number?: number | null
          explanation?: string | null
          id?: string
          is_published?: boolean
          learning_objective_id?: string | null
          options?: NonNullable<Json>
          program_id?: string | null
          prompt: string
          source_name?: string | null
          source_url?: string | null
          subject_id: string
          tags?: string[]
          task_key: string
          task_type?: string | null
          title?: string | null
          topic_id?: string | null
          updated_at?: string
        }
        Update: {
          answer_type?: string
          correct_answer?: Json | null
          created_at?: string
          difficulty?: Database["public"]["Enums"]["difficulty_level"]
          estimated_time_minutes?: number | null
          exam_section?: string | null
          exam_task_number?: number | null
          explanation?: string | null
          id?: string
          is_published?: boolean
          learning_objective_id?: string | null
          options?: NonNullable<Json>
          program_id?: string | null
          prompt?: string
          source_name?: string | null
          source_url?: string | null
          subject_id?: string
          tags?: string[]
          task_key?: string
          task_type?: string | null
          title?: string | null
          topic_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_learning_objective_id_fkey"
            columns: ["learning_objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "subject_programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_activity_log: {
        Row: {
          action_type: string
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          metadata: NonNullable<Json>
          student_profile_id: string | null
          teacher_profile_id: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          metadata?: NonNullable<Json>
          student_profile_id?: string | null
          teacher_profile_id: string
        }
        Update: {
          action_type?: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          metadata?: NonNullable<Json>
          student_profile_id?: string | null
          teacher_profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_activity_log_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_activity_log_teacher_profile_id_fkey"
            columns: ["teacher_profile_id"]
            isOneToOne: false
            referencedRelation: "teacher_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_ai_suggestions: {
        Row: {
          created_at: string
          id: string
          input: NonNullable<Json>
          output: NonNullable<Json>
          scenario: string
          status: string
          student_profile_id: string | null
          teacher_profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          input?: NonNullable<Json>
          output?: NonNullable<Json>
          scenario: string
          status?: string
          student_profile_id?: string | null
          teacher_profile_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          input?: NonNullable<Json>
          output?: NonNullable<Json>
          scenario?: string
          status?: string
          student_profile_id?: string | null
          teacher_profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_ai_suggestions_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_ai_suggestions_teacher_profile_id_fkey"
            columns: ["teacher_profile_id"]
            isOneToOne: false
            referencedRelation: "teacher_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_assignments: {
        Row: {
          comment: string | null
          created_at: string
          due_date: string | null
          id: string
          lesson_id: string | null
          material_id: string | null
          status: string
          student_profile_id: string
          task_id: string | null
          teacher_profile_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          lesson_id?: string | null
          material_id?: string | null
          status?: string
          student_profile_id: string
          task_id?: string | null
          teacher_profile_id: string
          title: string
          updated_at?: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          lesson_id?: string | null
          material_id?: string | null
          status?: string
          student_profile_id?: string
          task_id?: string | null
          teacher_profile_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_assignments_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_assignments_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_assignments_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_assignments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_assignments_teacher_profile_id_fkey"
            columns: ["teacher_profile_id"]
            isOneToOne: false
            referencedRelation: "teacher_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_notes: {
        Row: {
          content: string
          created_at: string
          id: string
          note_type: string
          student_profile_id: string
          subject_id: string | null
          teacher_profile_id: string
          topic_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          note_type?: string
          student_profile_id: string
          subject_id?: string | null
          teacher_profile_id: string
          topic_id?: string | null
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          note_type?: string
          student_profile_id?: string
          subject_id?: string | null
          teacher_profile_id?: string
          topic_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_notes_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_notes_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_notes_teacher_profile_id_fkey"
            columns: ["teacher_profile_id"]
            isOneToOne: false
            referencedRelation: "teacher_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_notes_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_profiles: {
        Row: {
          bio: string | null
          created_at: string
          display_name: string | null
          experience_years: number | null
          id: string
          language: string
          specialization: string | null
          subjects: string[] | null
          timezone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          created_at?: string
          display_name?: string | null
          experience_years?: number | null
          id?: string
          language?: string
          specialization?: string | null
          subjects?: string[] | null
          timezone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          bio?: string | null
          created_at?: string
          display_name?: string | null
          experience_years?: number | null
          id?: string
          language?: string
          specialization?: string | null
          subjects?: string[] | null
          timezone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      teacher_student_links: {
        Row: {
          created_at: string
          ended_at: string | null
          id: string
          started_at: string | null
          status: string
          student_profile_id: string
          teacher_profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ended_at?: string | null
          id?: string
          started_at?: string | null
          status?: string
          student_profile_id: string
          teacher_profile_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          ended_at?: string | null
          id?: string
          started_at?: string | null
          status?: string
          student_profile_id?: string
          teacher_profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_student_links_student_profile_id_fkey"
            columns: ["student_profile_id"]
            isOneToOne: false
            referencedRelation: "student_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_student_links_teacher_profile_id_fkey"
            columns: ["teacher_profile_id"]
            isOneToOne: false
            referencedRelation: "teacher_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      test_tasks: {
        Row: {
          created_at: string
          id: string
          order_index: number
          points: number
          task_id: string
          test_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          order_index?: number
          points?: number
          task_id: string
          test_id: string
        }
        Update: {
          created_at?: string
          id?: string
          order_index?: number
          points?: number
          task_id?: string
          test_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_tasks_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_tasks_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
        ]
      }
      tests: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          difficulty: number
          duration_minutes: number | null
          id: string
          is_public: boolean
          program_id: string | null
          subject_id: string
          test_type: string
          title: string
          topic_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          difficulty?: number
          duration_minutes?: number | null
          id?: string
          is_public?: boolean
          program_id?: string | null
          subject_id: string
          test_type?: string
          title: string
          topic_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          difficulty?: number
          duration_minutes?: number | null
          id?: string
          is_public?: boolean
          program_id?: string | null
          subject_id?: string
          test_type?: string
          title?: string
          topic_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tests_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "subject_programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tests_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tests_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      topic_prerequisites: {
        Row: {
          created_at: string
          id: string
          prerequisite_topic_id: string
          topic_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          prerequisite_topic_id: string
          topic_id: string
        }
        Update: {
          created_at?: string
          id?: string
          prerequisite_topic_id?: string
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "topic_prerequisites_prerequisite_topic_id_fkey"
            columns: ["prerequisite_topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "topic_prerequisites_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      topics: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          exam_section: string | null
          id: string
          is_public: boolean
          level: number
          parent_topic_id: string | null
          pcs_key: string | null
          slug: string | null
          sort_order: number
          source_standard: string | null
          subject_id: string
          theme_code: string | null
          title: string
          topic_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          exam_section?: string | null
          id?: string
          is_public?: boolean
          level?: number
          parent_topic_id?: string | null
          pcs_key?: string | null
          slug?: string | null
          sort_order?: number
          source_standard?: string | null
          subject_id: string
          theme_code?: string | null
          title: string
          topic_type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          exam_section?: string | null
          id?: string
          is_public?: boolean
          level?: number
          parent_topic_id?: string | null
          pcs_key?: string | null
          slug?: string | null
          sort_order?: number
          source_standard?: string | null
          subject_id?: string
          theme_code?: string | null
          title?: string
          topic_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "topics_parent_topic_id_fkey"
            columns: ["parent_topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "topics_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          created_at: string
          id: string
          onboarding_completed: boolean
          screen_style: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          onboarding_completed?: boolean
          screen_style?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          onboarding_completed?: boolean
          screen_style?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      assign_self_role: {
        Args: { _role: Database["public"]["Enums"]["app_role"] }
        Returns: undefined
      }
      can_teacher_view_lesson: {
        Args: { _lesson_id: string }
        Returns: boolean
      }
      count_ai_requests_today: {
        Args: { _ip: string; _user_id: string }
        Returns: {
          global_api_count: number
          user_count: number
        }[]
      }
      find_teacher_by_email: {
        Args: { _email: string }
        Returns: {
          display_name: string
          specialization: string
          teacher_profile_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_my_teacher_profile: {
        Args: { _teacher_profile_id: string }
        Returns: boolean
      }
      is_teacher_of_student: {
        Args: { _student_profile_id: string; _user_id: string }
        Returns: boolean
      }
      pcs_import: { Args: { mode?: string; payload: Json }; Returns: Json }
      pcs_import_diagnostic: {
        Args: { mode?: string; payload: Json }
        Returns: Json
      }
      student_linked_to_teacher_profile: {
        Args: { _teacher_profile_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "teacher" | "student"
      diagnostic_type: "entry" | "weekly" | "weekly_subject" | "external"
      difficulty_level: "easy" | "medium" | "hard" | "adaptive"
      lesson_status:
        | "locked"
        | "available"
        | "completed"
        | "missed"
        | "planned"
        | "in_progress"
        | "skipped"
        | "rescheduled"
      resource_type: "theory" | "video" | "practice"
      user_role: "student" | "teacher"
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
      app_role: ["admin", "teacher", "student"],
      diagnostic_type: ["entry", "weekly", "weekly_subject", "external"],
      difficulty_level: ["easy", "medium", "hard", "adaptive"],
      lesson_status: [
        "locked",
        "available",
        "completed",
        "missed",
        "planned",
        "in_progress",
        "skipped",
        "rescheduled",
      ],
      resource_type: ["theory", "video", "practice"],
      user_role: ["student", "teacher"],
    },
  },
} as const
