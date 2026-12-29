import { useEffect, useState } from "react";

import { FAQ, type FaqItem } from "../support/faq";

import { fetchPublishedFaq } from "./api";

export function usePublishedFaq(topic?: FaqItem["topic"]) {
  const [items, setItems] = useState<FaqItem[]>(FAQ);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetchPublishedFaq(controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) {
          setItems(rows);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setItems(FAQ);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  const visible = topic ? items.filter((item) => item.topic === topic) : items;
  return { items: visible, loading };
}
