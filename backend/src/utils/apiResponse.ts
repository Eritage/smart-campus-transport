import { MessageKey } from "../constants/messageKeys.js";

type Pagination = {
  totalItems: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
};

export const apiResponse = <T>({
  message,
  data,
  code,
  success = true,
  pagination,
}: {
  message: string;
  code: MessageKey;
  data?: T;
  success?: boolean;
  pagination?: Pagination;
}) => ({
  success,
  message,
  code,
  data,
  pagination,
});
