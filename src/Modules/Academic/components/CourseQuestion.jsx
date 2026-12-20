import { Group, Radio, Text, Textarea } from "@mantine/core";
import PropTypes from "prop-types";

// One feedback question for the course being filled: option buttons, or a
// text box for a question without options.
export default function CourseQuestion({
  question,
  answer,
  required,
  error,
  onOption,
  onText,
}) {
  const scaled = question.options.length > 0;
  return (
    <div
      style={{ marginBottom: 20 }}
      data-unanswered={error ? "true" : undefined}
    >
      <Text fw={600} mb={6}>
        {question.text}
        {required && scaled && (
          <Text component="span" c="red">
            {" "}
            *
          </Text>
        )}
      </Text>
      {scaled ? (
        <Radio.Group
          name={`q${question.id}`}
          value={answer.option_id === null ? null : String(answer.option_id)}
          onChange={(value) => onOption(question.id, Number(value))}
          error={error ? "Please choose an answer" : undefined}
        >
          <Group gap="lg">
            {question.options.map((o) => (
              <Radio key={o.id} value={String(o.id)} label={o.text} />
            ))}
          </Group>
        </Radio.Group>
      ) : (
        <Textarea
          aria-label={question.text}
          placeholder="Your feedback (optional)"
          autosize
          minRows={2}
          value={answer.text_answer}
          onChange={(e) => onText(question.id, e.currentTarget.value)}
        />
      )}
    </div>
  );
}

CourseQuestion.propTypes = {
  question: PropTypes.shape({
    id: PropTypes.number.isRequired,
    text: PropTypes.string.isRequired,
    options: PropTypes.arrayOf(
      PropTypes.shape({ id: PropTypes.number, text: PropTypes.string }),
    ).isRequired,
  }).isRequired,
  answer: PropTypes.shape({
    option_id: PropTypes.number,
    text_answer: PropTypes.string,
  }).isRequired,
  required: PropTypes.bool,
  error: PropTypes.bool,
  onOption: PropTypes.func.isRequired,
  onText: PropTypes.func.isRequired,
};
