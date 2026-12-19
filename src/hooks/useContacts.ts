import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Tables, TablesInsert } from "@/integrations/supabase/types";
import { applyTokenSearch } from "@/lib/searchTokens";
import { fetchAllRows } from "@/lib/fetchAllRows";

export type Contact = Tables<"contacts"> & {
  connection_strength?: string;
  facebook_url?: string;
  instagram_url?: string;
  marketing_status?: string;
  last_email_received?: string;
  seniority_level?: string;
  function?: string;
  next_recommended_action?: string;
  buying_signals?: string;
  pain_point?: string;
  interest_level?: string;
  lqs?: number;
  email_messages_count?: number;
  labels?: string;
  done_activities?: number;
};

export type ContactInsert = TablesInsert<"contacts">;

export interface ContactFilters {
  search?: string;
  companyIds?: string[];
  workLocations?: string[];
  titles?: string[];
  seniorityLevels?: string[];
  marketingStatuses?: string[];
  labels?: string[];
  functions?: string[];
  interestLevels?: string[];
  connectionStrengths?: string[];
}

export interface ContactSorting {
  column: keyof Contact | null;
  direction: "asc" | "desc";
}

export function useContacts(
  filters: ContactFilters = {},
  sorting: ContactSorting = { column: null, direction: "desc" }
) {
  return useQuery({
    queryKey: ["contacts", filters, sorting],
    queryFn: async () => {
      let query = supabase.from("contacts").select("*, companies!contacts_company_id_fkey(company_name)");

      query = applyTokenSearch(query, ["first_name", "last_name", "email", "phone"], filters.search);

      // Apply multi-select filters
      if (filters.companyIds && filters.companyIds.length > 0) {
        query = query.in("company_id", filters.companyIds);
      }

      if (filters.workLocations && filters.workLocations.length > 0) {
        query = query.in("work_location", filters.workLocations);
      }

      if (filters.titles && filters.titles.length > 0) {
        query = query.in("title", filters.titles);
      }

      if (filters.seniorityLevels && filters.seniorityLevels.length > 0) {
        query = query.in("seniority_level", filters.seniorityLevels);
      }

      if (filters.marketingStatuses && filters.marketingStatuses.length > 0) {
        query = query.in("marketing_status", filters.marketingStatuses);
      }

      if (filters.labels && filters.labels.length > 0) {
        query = query.in("labels", filters.labels);
      }

      if (filters.functions && filters.functions.length > 0) {
        query = query.in("function", filters.functions);
      }

      if (filters.interestLevels && filters.interestLevels.length > 0) {
        query = query.in("interest_level", filters.interestLevels);
      }

      if (filters.connectionStrengths && filters.connectionStrengths.length > 0) {
        query = query.in("connection_strength", filters.connectionStrengths);
      }

      // Apply sorting. `id` goes last so the order is total — most contacts have a
      // null last_contacted, and paging over ties would repeat or skip rows.
      if (sorting.column) {
        query = query.order(sorting.column, { ascending: sorting.direction === "asc" });
      } else {
        query = query.order("last_contacted", { ascending: false, nullsFirst: false });
      }
      query = query.order("id", { ascending: true });

      // Paged: a single request is silently truncated at 1,000 rows, which hid
      // every contact without a last_contacted date from pickers and the table.
      return fetchAllRows(query);
    },
  });
}

export function useContactFilterOptions() {
  return useQuery({
    queryKey: ["contact-filter-options"],
    queryFn: async () => {
      const [contactsResult, companiesResult] = await Promise.all([
        supabase.from("contacts").select("work_location, title, seniority_level, marketing_status, labels, function, interest_level, connection_strength"),
        supabase.from("companies").select("id, company_name"),
      ]);

      if (contactsResult.error) throw contactsResult.error;
      if (companiesResult.error) throw companiesResult.error;

      const workLocations = [...new Set(contactsResult.data?.map((c) => c.work_location).filter(Boolean))] as string[];
      const titles = [...new Set(contactsResult.data?.map((c) => c.title).filter(Boolean))] as string[];
      const seniorityLevels = [...new Set(contactsResult.data?.map((c) => c.seniority_level).filter(Boolean))] as string[];
      const marketingStatuses = [...new Set(contactsResult.data?.map((c) => c.marketing_status).filter(Boolean))] as string[];
      const labels = [...new Set(contactsResult.data?.map((c) => c.labels).filter(Boolean))] as string[];
      const functions = [...new Set(contactsResult.data?.map((c) => c.function).filter(Boolean))] as string[];
      const interestLevels = [...new Set(contactsResult.data?.map((c) => c.interest_level).filter(Boolean))] as string[];
      const connectionStrengths = [...new Set(contactsResult.data?.map((c) => c.connection_strength).filter(Boolean))] as string[];
      const companies = companiesResult.data || [];

      return { workLocations, titles, seniorityLevels, marketingStatuses, labels, functions, interestLevels, connectionStrengths, companies };
    },
  });
}

export function useCreateContact() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (contact: ContactInsert) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data, error } = await supabase
        .from("contacts")
        .insert({ ...contact, user_id: user.id })
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["contact-filter-options"] });
      queryClient.invalidateQueries({ queryKey: ["company-contacts"] });
    },
  });
}

export function useUpdateContact() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Contact> & { id: string }) => {
      const { data, error } = await supabase
        .from("contacts")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["contact-filter-options"] });
      queryClient.invalidateQueries({ queryKey: ["company-contacts"] });
    },
  });
}

export function useContactsByCompany(companyId: string | null) {
  return useQuery({
    queryKey: ["company-contacts", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      
      const { data, error } = await supabase
        .from("contacts")
        .select("*")
        .eq("company_id", companyId)
        .order("first_name", { ascending: true });
      
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });
}

export function useDeleteContacts() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase
        .from("contacts")
        .delete()
        .in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["contact-filter-options"] });
      queryClient.invalidateQueries({ queryKey: ["company-contacts"] });
    },
  });
}
